const RANKS={
"02":{fqMin:2,fqMax:55},
"38":{fqMin:56,fqMax:60},
"3D":{fqMin:61,fqMax:75},
"4C":{fqMin:76,fqMax:80},
"51":{fqMin:81,fqMax:100},
"65":{fqMin:101,fqMax:120},
"79":{fqMin:121,fqMax:140},
"8D":{fqMin:141,fqMax:160},
"A1":{fqMin:161,fqMax:180},
"B5":{fqMin:181,fqMax:200},
"C9":{fqMin:201,fqMax:220},
"DD":{fqMin:221,fqMax:248}
};
const BQ_MIN=2,BQ_MAX=248;
const BQ_D_MIN=245;
const LOCATION_SEED_MAX=0x7FFF;
const LOCATION_FQ_BANDS=[
{fqMin:2,fqMax:50,locationMax:47},
{fqMin:51,fqMax:80,locationMax:131},
{fqMin:81,fqMax:248,locationMax:150}
];
const QUEST015="Quest 015";
const QUEST015_EXC={seed:0x0032,fq:0x02,loc:5,bqFill:2};
const isQuest015InFQRange=(seed,fqMin,fqMax)=>seed===QUEST015_EXC.seed&&QUEST015_EXC.fq>=fqMin&&QUEST015_EXC.fq<=fqMax;
function hasConditionValue(raw){return raw!=null&&String(raw).trim()!=="";}
function parseBaseQuality(raw){
if(!hasConditionValue(raw))return null;
const value=Number(String(raw).trim());
return Number.isInteger(value)&&value>=BQ_MIN&&value<=BQ_MAX?value:NaN;
}
function parseLocationCode(raw){
if(!hasConditionValue(raw))return null;
const text=String(raw).trim();
if(!/^[0-9A-Fa-f]{1,2}$/.test(text))return NaN;
const value=parseInt(text,16);
return value>=0x01&&value<=0x96?value:NaN;
}
function getLocationBQFilters(conds){
const location=parseLocationCode(conds&&conds.location);
const baseQ=parseBaseQuality(conds&&conds.bq);
return{location,baseQ,valid:!Number.isNaN(location)&&!Number.isNaN(baseQ)};
}
function getLocationMax(finalQuality){
for(const band of LOCATION_FQ_BANDS)if(finalQuality<=band.fqMax)return band.locationMax;
}
function locationFromR3(r3,finalQuality){return(r3%getLocationMax(finalQuality))+1;}
function calcFinalQuality(baseQ,r1){
const final=baseQ+Math.trunc(r1%BQ_MODULO[baseQ]-BQ_TENTH[baseQ]);
return final<BQ_MIN?BQ_MIN:final>BQ_MAX?BQ_MAX:final;
}
const BQ_MODULO=new Int32Array(256),BQ_TENTH=new Float64Array(256);
const BQ_FQ_LO=new Int32Array(256),BQ_FQ_HI=new Int32Array(256);
let BQ_D_FQ=BQ_MAX;
for(let b=BQ_MIN;b<=BQ_MAX;b++){
const m=Math.floor(b/10)*2+1;
BQ_MODULO[b]=m;
BQ_TENTH[b]=b/10;
let lo=BQ_MAX,hi=BQ_MIN;
for(let r=0;r<m;r++){
const f=calcFinalQuality(b,r);
if(f<lo)lo=f;
if(f>hi)hi=f;
}
BQ_FQ_LO[b]=lo;
BQ_FQ_HI[b]=hi;
if(b>=BQ_D_MIN&&lo<BQ_D_FQ)BQ_D_FQ=lo;
}
const bqScanRangeCache={};
function getBaseQScanRange(fqMin,fqMax){
const key=fqMin+':'+fqMax;
let r=bqScanRangeCache[key];
if(!r){
let lo=BQ_MIN,hi=BQ_MAX;
while(lo<=BQ_MAX&&BQ_FQ_HI[lo]<fqMin)lo++;
while(hi>=BQ_MIN&&BQ_FQ_LO[hi]>fqMax)hi--;
r=bqScanRangeCache[key]={lo,hi};
}
return r;
}
const BQ_FEAS_R1_END=0x8000;
let bqCountFeasibility=null,bqFeasWork=null;
function advanceBqCountFeasibility(untilR1){
if(bqCountFeasibility)return true;
if(!bqFeasWork){
const keys=Object.keys(RANKS),acc={};
for(const k of keys)acc[k]={minTotal:Infinity,minGroup:Infinity,zero:false};
bqFeasWork={keys,acc,pre:new Int32Array(BQ_MAX+2),r1:0};
}
const w=bqFeasWork,pre=w.pre;
const cnt=(lo,hi)=>hi<lo?0:pre[hi]-pre[lo-1];
const end=untilR1<BQ_FEAS_R1_END?untilR1:BQ_FEAS_R1_END;
for(;w.r1<end;w.r1++){
pre.fill(0);
for(let bq=BQ_MIN;bq<=BQ_MAX;bq++)pre[calcFinalQuality(bq,w.r1)]++;
for(let q=1;q<pre.length;q++)pre[q]+=pre[q-1];
for(const k of w.keys){
const{fqMin,fqMax}=RANKS[k],tot=cnt(fqMin,fqMax);
const a=w.acc[k];
if(tot===0){a.zero=true;continue;}
if(tot<a.minTotal)a.minTotal=tot;
for(const band of LOCATION_FQ_BANDS){
const n=cnt(Math.max(fqMin,band.fqMin),Math.min(fqMax,band.fqMax));
if(n>0&&n<a.minGroup)a.minGroup=n;
}
}
}
if(w.r1<BQ_FEAS_R1_END)return false;
bqCountFeasibility=w.acc;
bqFeasWork=null;
return true;
}
function getBqCountFeasibility(){
if(!bqCountFeasibility)advanceBqCountFeasibility(BQ_FEAS_R1_END);
return bqCountFeasibility;
}
function isBqCountRankPossible(rank,mode){
const key=hex2(rank),info=RANKS[key];
if(!info)return true;
if(mode==='D'||mode==='Dp')return info.fqMax>=BQ_D_FQ;
if(mode==='1p'&&isQuest015InFQRange(QUEST015_EXC.seed,info.fqMin,info.fqMax))return true;
const f=getBqCountFeasibility()[key];
if(mode==='0'||mode==='0p')return f.zero;
return(mode==='1'?f.minTotal:f.minGroup)===1;
}
function formatRanges(nums){
if(nums.length===0)return C16;
const s=[...nums].sort((a,b)=>a-b),ranges=[];
for(let i=0,j;i<s.length;i=j){
for(j=i+1;j<s.length&&s[j]===s[j-1]+1;j++);
ranges.push(j-1>i?`${s[i]}-${s[j-1]}`:`${s[i]}`);
}
return ranges.join(',');
}
let SEED_TO_TIMERS_CACHE=null;
function ensureSeedTimerCache(){
if(SEED_TO_TIMERS_CACHE)return;
SEED_TO_TIMERS_CACHE={};
for(let t=0;t<65536;t++){
const s=atFromRng(lcg(lcg(t)));
(SEED_TO_TIMERS_CACHE[s]||(SEED_TO_TIMERS_CACHE[s]=[])).push(t);
}
}
function timerToR1R3(timer){
const x1=lcg(timer);
return{r1:atFromRng(x1),r3:atFromRng(lcg(lcg(x1)))};
}
function calcLocations(seed,rStr){
const{fqMin,fqMax}=RANKS[rStr]||{fqMin:BQ_MIN,fqMax:BQ_MAX};
const seenLocations={},outputOrder=[];
let timerCount=0,emptyTimers=0;
const addLoc=(timer,loc,bqs)=>{
let set=seenLocations[loc];
if(!set){
set=seenLocations[loc]=new Set();
outputOrder.push({timer,location:loc,minBq:bqs[0]});
}
for(const bq of bqs)set.add(bq);
};
ensureSeedTimerCache();
const scan=getBaseQScanRange(fqMin,fqMax);
for(const timer of SEED_TO_TIMERS_CACHE[seed]||[]){
const{r1,r3}=timerToR1R3(timer);
const locToBq={};
for(let baseQ=scan.lo;baseQ<=scan.hi;baseQ++){
const finalQ=calcFinalQuality(baseQ,r1);
if(finalQ<fqMin||finalQ>fqMax)continue;
const calcLoc=locationFromR3(r3,finalQ);
(locToBq[calcLoc]||(locToBq[calcLoc]=[])).push(baseQ);
}
timerCount++;
let any=false;
for(const loc in locToBq){any=true;addLoc(timer,+loc,locToBq[loc]);}
if(!any)emptyTimers++;
}
if(isQuest015InFQRange(seed,fqMin,fqMax))addLoc(QUEST015,QUEST015_EXC.loc,[QUEST015_EXC.bqFill]);
outputOrder.sort((a,b)=>{
if(a.timer===QUEST015)return 1;
if(b.timer===QUEST015)return-1;
return a.timer!==b.timer?a.timer-b.timer:a.minBq-b.minBq;
});
return{outputOrder,seenLocations,timerCount,emptyTimers};
}
let _cachedLocData=null,_cachedLocSeed=null,_cachedLocRankKey=null;
function resetLocationCache(){_cachedLocData=_cachedLocSeed=_cachedLocRankKey=null;}
function getLocDataCached(seed,targetRankKey){
if(!Number.isInteger(seed)||seed<0||seed>LOCATION_SEED_MAX||targetRankKey==null)return null;
if(!peekLocDataCached(seed,targetRankKey)){
_cachedLocData=calcLocations(seed,targetRankKey);
_cachedLocSeed=seed;
_cachedLocRankKey=targetRankKey;
}
return _cachedLocData;
}
function peekLocDataCached(seed,targetRankKey){
return _cachedLocData&&_cachedLocSeed===seed&&_cachedLocRankKey===targetRankKey?_cachedLocData:null;
}
function matchesLocationBQ(locData,locNum,targetLocNum,targetBqNum){
const bqs=locData&&locData.seenLocations[locNum];
return!!bqs
&&(targetLocNum===null||locNum===targetLocNum)
&&(targetBqNum===null||bqs.has(targetBqNum));
}
function hex2(n){return n.toString(16).toUpperCase().padStart(2,'0');}
function hex4(n){return n.toString(16).toUpperCase().padStart(4,'0');}
function dispName(eng){return DISPLAY_LANG!=='EN'?eng.mapNameJP:eng.mapName;}
function dispBoss(eng){return DISPLAY_LANG!=='EN'?eng.bossNameJP:eng.bossName;}
function buildOnlyMonExpectedStr(conds){
if(!(conds&&conds.onlyMon))return'';
let name=conds.onlyMon;
if(DISPLAY_LANG!=='EN')for(const id in MONSTER_DB)if(MONSTER_DB[id].en===conds.onlyMon){name=MONSTER_DB[id].jp;break;}
return name+EL_ONLY;
}
function resolveRankKey(rStr,rankNum){
return RANKS[rStr]?rStr:rankNum!==undefined&&RANKS[rankNum]?rankNum:null;
}
const rankInfoList=ranks=>ranks.map(rank=>{const rStr=hex2(rank);return{rank,rStr,targetRankKey:resolveRankKey(rStr,rank)};});
function checkBasicConds(searchEngine,conds){
if(conds.prefix&&searchEngine._details[5]!=conds.prefix)return false;
if(conds.suffix&&searchEngine._details[6]!=conds.suffix)return false;
if(conds.locale&&searchEngine.MapLocale!=conds.locale)return false;
if(conds.lv&&searchEngine._details[4]!=conds.lv)return false;
if(conds.env&&searchEngine._details[3]!=conds.env)return false;
if(conds.monster&&searchEngine._details[2]!=conds.monster)return false;
if(conds.depth&&searchEngine._details[1]!=conds.depth)return false;
if(conds.boss&&searchEngine._details[0]!=conds.boss)return false;
return true;
}
function isCombinedElistMonsterSearch(conds){
return!!(conds&&conds.onlyMon)&&['2','3','4','PARTIAL_NONE'].includes(conds.elist);
}
function checkOnlyMonPossible(searchEngine,conds){
if(!(conds&&conds.onlyMon))return true;
const baseMR=searchEngine.monsterRank,maxFloorMR=floorMRAt(baseMR,searchEngine.floorCount-1);
for(let fMR=baseMR;fMR<=maxFloorMR;fMR++)if(matchesOnlyMonFloor(searchEngine._details[3],fMR,conds.onlyMon))return true;
return false;
}
function allBqsD(bqs){
for(const bq of bqs)if(bq<BQ_D_MIN)return false;
return true;
}
function checkLocationBQ(seed,conds,searchFilterLoc,targetRankKey){
const{location,baseQ,valid}=getLocationBQFilters(conds);
if(!valid)return false;
const bqCount=conds.bqCount||"";
if(location===null&&baseQ===null&&!searchFilterLoc&&!bqCount)return true;
if(seed>LOCATION_SEED_MAX||targetRankKey==null)return false;
const locData=getLocDataCached(seed,targetRankKey);
if(!locData)return false;
const noLoc=locData.outputOrder.length===0;
if(bqCount==="0")return noLoc&&locData.timerCount>0;
if(noLoc&&searchFilterLoc)return false;
if(bqCount==="0p"){if(!locData.emptyTimers)return false;}
else if(noLoc)return false;
if(location!==null||baseQ!==null){
let found=false;
for(const o of locData.outputOrder)if(matchesLocationBQ(locData,o.location,location,baseQ)){found=true;break;}
if(!found)return false;
}
const sets=locData.seenLocations;
switch(bqCount){
case"1":{
const all=new Set();
for(const loc in sets)for(const bq of sets[loc])all.add(bq);
return all.size===1;
}
case"D":for(const loc in sets)if(!allBqsD(sets[loc]))return false;return true;
case"Dp":for(const loc in sets)if(allBqsD(sets[loc]))return true;return false;
case"1p":for(const loc in sets)if(sets[loc].size===1)return true;return false;
}
return true;
}
function checkUltimateCondsMatch(engine,seed,targetRankKey,conds,searchFilterLoc){
resetLocationCache();
return checkBasicConds(engine,conds)&&checkLocationBQ(seed,conds,searchFilterLoc,targetRankKey);
}
function makeDBadge(dValue){
return dValue>0?` <span class="flag-d">${dValue}</span>`:'';
}
function getElistMonsterBadge(envType,floorMR,targetCount,onlyMonNameStr){
const result={badge:'',isCombinedHit:false};
const spawnDb=getSpawnList(envType,floorMR);
if(!spawnDb.length)return result;
result.isCombinedHit=matchesOnlyMonFloor(envType,floorMR,onlyMonNameStr);
if(targetCount>0){
const names=[];
for(const e of spawnDb){
if(e.length<2)continue;
if(MONSTER_DB[e[0]])names.push(getMonsterDisplayName(e[0]));
if(names.length===targetCount)break;
}
if(names.length>0)result.badge=`<br><span style="display:inline-block;color:#aaa;font-size:11px;">${names.join(' + ')}</span>`;
}
return result;
}
function evalElistFloorHit(searchEngine,f,info,elistCond){
const{kind,count}=classifyElistState(info.state);
const targetCount=kind==='reduced'?count:0;
const isElistHit=targetCount>0&&elistCond===String(targetCount)
||elistCond==='PARTIAL_NONE'&&kind==='partial'
||elistCond==='ONLY'&&kind==='only'
||elistCond==='NONE'&&kind==='none'
||elistCond==='SIZE_15'&&searchEngine.di[f][2]===15;
return{targetCount,isElistHit};
}
function noteElistHit(result,info,text,f,done){
if(info.dValue>0)result.hasMatchedD=true;
if(done)return false;
if(result.specialHitDetails[result.specialHitDetails.length-1]!==text)result.specialHitDetails.push(text);
if(result.jumpToFloor===-1)result.jumpToFloor=f;
return true;
}
function checkElistAndD(searchEngine,conds,searchOnlyWithD,_onlyMonExpectedStr){
const result={match:true,specialHitDetails:[],jumpToFloor:-1,hasMatchedD:false};
const elist=conds.elist,multi=elist==='MULTI_SPECIAL';
if(!(elist||conds.onlyMon||searchOnlyWithD))return result;
const isCombinedSearch=isCombinedElistMonsterSearch(conds);
let hasAnyD=false;
let elistMatched=!isCombinedSearch&&!elist;
let onlyMatched=!isCombinedSearch&&!conds.onlyMon;
const specials=[];
const envType=searchEngine._details[3],baseMR=searchEngine._details[2];
for(let f=0;f<searchEngine.floorCount;f++){
const info=getFloorElistInfo(searchEngine,f);
if(!info.state)continue;
if(info.dValue>0)hasAnyD=true;
const{targetCount,isElistHit}=evalElistFloorHit(searchEngine,f,info,elist);
let monBadge='',isCombinedMatchedThisFloor=false;
if((targetCount>0&&(elist===String(targetCount)||(elist==='SIZE_15'&&isElistHit)))||(isCombinedSearch&&isElistHit)){
const badgeData=getElistMonsterBadge(envType,floorMRAt(baseMR,f),targetCount,isCombinedSearch?conds.onlyMon:null);
monBadge=badgeData.badge;
isCombinedMatchedThisFloor=badgeData.isCombinedHit;
}
const onlyHit=!isCombinedSearch&&conds.onlyMon&&info.state.includes(_onlyMonExpectedStr);
if(!(multi||(isCombinedSearch?isCombinedMatchedThisFloor:elist&&isElistHit||onlyHit)))continue;
const text=`B${f+1}F: ${info.state}${makeDBadge(info.dValue)}${monBadge}`;
if(multi)specials.push({f,dValue:info.dValue,text});
if(isCombinedSearch){
if(isCombinedMatchedThisFloor&&noteElistHit(result,info,text,f,elistMatched))elistMatched=onlyMatched=true;
}else{
if(elist&&!multi&&isElistHit&&noteElistHit(result,info,text,f,elistMatched))elistMatched=true;
if(onlyHit&&noteElistHit(result,info,text,f,onlyMatched))onlyMatched=true;
}
}
if(multi){
elistMatched=specials.length>=2;
if(elistMatched){
for(const s of specials){
if(!result.specialHitDetails.includes(s.text))result.specialHitDetails.push(s.text);
if(s.dValue>0)result.hasMatchedD=true;
}
if(result.jumpToFloor===-1)result.jumpToFloor=specials[0].f;
}
}
if((searchOnlyWithD&&!hasAnyD)||!elistMatched||!onlyMatched)result.match=false;
else if(searchOnlyWithD&&(elist||conds.onlyMon)&&!multi&&!result.hasMatchedD)result.match=false;
return result;
}
const ANOM_RULE={
tkb:{i18n:'TKB1_1',test:s=>[s.first.tkb!==-1,s.first.tkb]},
chamber:{i18n:'TKB2_1',iso:true,test:s=>[s.first.chamber!==-1,s.first.chamber]},
multi_chamber:{i18n:'TKB2_2',iso:true,test:s=>[s.chamberFloors>=2,s.first.chamber]},
multi_region:{i18n:'TKB2_3',iso:true,test:s=>[s.first.multiRegion!==-1,s.first.multiRegion]},
tkb_chamber:{i18n:'TKB1_2',iso:true,test:s=>[s.combo,s.first.tkb!==-1?s.first.tkb:s.first.chamber]},
nochest:{i18n:'TKB1_3',test:s=>[s.first.nochest!==-1,s.first.nochest]},
stair:{i18n:'TKB3_0',test:s=>[s.first.stair!==-1,s.first.stair]},
ghost:{i18n:'TKB3_1',test:s=>[s.first.ghost!==-1,s.first.ghost]},
softlock:{i18n:'TKB3_2',test:s=>[s.first.softlock!==-1,s.first.softlock]}
};
function anomRule(key){
switch(key){
case'tkb':return ANOM_RULE.tkb;
case'nochest':return ANOM_RULE.nochest;
case'chamber':return ANOM_RULE.chamber;
case'stair':return ANOM_RULE.stair;
case'ghost':return ANOM_RULE.ghost;
case'softlock':return ANOM_RULE.softlock;
case'multi_region':return ANOM_RULE.multi_region;
case'multi_chamber':return ANOM_RULE.multi_chamber;
case'tkb_chamber':return ANOM_RULE.tkb_chamber;
}
return null;
}
const ghostLineHtml=(f,at)=>`<span class="an-ghost" data-f="${f}">B${f+1}F ${TKB3_1}: ${at}</span>`;
function checkAnomalies(searchEngine,conds){
const result={match:true,anomalyDetails:[],jumpToFloor:-1};
const key=conds.anomaly;
if(key==="")return result;
const rule=anomRule(key),skipIso=!(rule&&rule.iso),det=result.anomalyDetails;
const first={tkb:-1,nochest:-1,chamber:-1,stair:-1,ghost:-1,softlock:-1,multiRegion:-1};
const mark=(k,f)=>{if(first[k]===-1)first[k]=f;};
let combo=false,chamberFloors=0;
for(let f=0;f<searchEngine.floorCount;f++){
const fl=`B${f+1}F `;
if(key==='softlock'){
if(searchEngine.isStairOverflow[f]){
det.push(`<span class="an-lock">${fl}${TKB3_2}</span>`);
mark('softlock',f);
}
continue;
}
if(key==='ghost'){
const gs=[];
scanGhostStairs(searchEngine.di[f],gs);
if(gs.length>0){
const at=gs.join(', ');
det.push(ghostLineHtml(f,at));
(result.ghost||(result.ghost=[])).push([f,at]);
mark('ghost',f);
}
continue;
}
const anom=getFloorAnomalies(searchEngine,f,skipIso);
if(anom.hasInaccessibleStair){
det.push(`<span class="an-stair">${fl}${TKB3_0}</span>`);
mark('stair',f);
}
if(anom.hasInaccessibleChest){
if(anom.totalChests===1){
det.push(`<span class="an-empty">${fl}${TKB1_3}</span>`);
mark('nochest',f);
}else{
det.push(`<span class="an-chest">${fl}${TKB1_1}</span>`);
}
mark('tkb',f);
}
if(anom.hasChamber){
chamberFloors++;
if(anom.isolatedRegions.length>=2)mark('multiRegion',f);
const countBadges=anom.isolatedRegions.map(size=>`<span class="k12">${size}</span>`).join('');
det.push(`<span class="an-chamber">${fl}${TKB2_1} ${countBadges}</span>`);
mark('chamber',f);
if(anom.hasInaccessibleChest)combo=true;
}
}
if(rule){
const[ok,jump]=rule.test({first,chamberFloors,combo});
if(ok)result.jumpToFloor=jump;
else result.match=false;
}
return result;
}
function rankCanDropInMRRange(r,numMin,numMax){
for(let num=numMin;num<=numMax;num++){
if(r>=TableF[(num-1)*4+1]&&r<=TableF[(num-1)*4+2])return true;
}
return false;
}
function getRankSMRInfo(rank,conds){
const c=conds||{},outside=(v,lo,hi)=>v<lo||v>hi;
if(hasConditionValue(c.bq)){
const bq=parseBaseQuality(c.bq),rankInfo=RANKS[hex2(rank)];
if(Number.isNaN(bq)||rankInfo&&(BQ_FQ_HI[bq]<rankInfo.fqMin||BQ_FQ_LO[bq]>rankInfo.fqMax))return null;
}
const[minSMR,maxSMR]=row4(TableC,8,rank,[1,9]);
if(c.monster&&outside(parseInt(c.monster),minSMR,maxSMR))return null;
const[floorLo,floorHi]=row4(TableB,9,rank,[2,16]);
if(c.depth&&outside(parseInt(c.depth),floorLo,floorHi))return null;
if(c.depth2&&parseInt(c.depth2)>floorHi)return null;
const[minBoss,maxBoss]=row4(TableD,9,rank,[1,12]);
if(c.boss&&outside(parseInt(c.boss),minBoss,maxBoss))return null;
if(c.lv){
const pick=(v,dft)=>v?parseInt(v):dft,clampLv=v=>v<1?1:v>99?99:v;
const base=(b,d,s)=>(b+d+s-4)*3;
const lvLo=clampLv(base(pick(c.boss,minBoss),pick(c.depth,floorLo),pick(c.monster,minSMR))-5);
const lvHi=clampLv(base(pick(c.boss,maxBoss),pick(c.depth,floorHi),pick(c.monster,maxSMR))+5);
if(outside(parseInt(c.lv),lvLo,lvHi))return null;
}
return{minSMR,maxSMR,maxFloorCount:c.depth?parseInt(c.depth):floorHi,minBoss,maxBoss};
}
function sharedRankFilter(ranksToSearch,conds,isBugSearch=false){
if(!getLocationBQFilters(conds).valid)return[];
if(conds.bqCount)ranksToSearch=ranksToSearch.filter(rank=>isBqCountRankPossible(rank,conds.bqCount));
if(!conds.onlyMon&&!conds.monster&&!hasConditionValue(conds.bq)&&!conds.hasBoxCond&&!conds.prefix&&!conds.suffix&&!conds.lv&&!conds.depth&&!conds.depth2&&!conds.boss)return ranksToSearch;
return ranksToSearch.filter(rank=>{
const info=getRankSMRInfo(rank,conds);
if(!info)return false;
const{minSMR,maxSMR,maxFloorCount,minBoss,maxBoss}=info;
if(conds.prefix&&!rowsHit(TableH,5,minSMR,maxSMR,parseInt(conds.prefix)))return false;
if(conds.suffix&&!rowsHit(TableI,4,minBoss,maxBoss,parseInt(conds.suffix)))return false;
const maxFloor=isBugSearch?15:maxFloorCount-1;
if(conds.hasBoxCond){
const maxPossibleNum=floorMRAt(maxSMR,maxFloor);
for(let r=10;r>=1;r--)if(conds.reqBox[r]>0&&!rankCanDropInMRRange(r,minSMR,maxPossibleNum))return false;
}
if(!conds.onlyMon)return true;
const targetEnv=conds.env?parseInt(conds.env):0;
const smrStart=conds.monster?parseInt(conds.monster):minSMR,smrEnd=conds.monster?parseInt(conds.monster):maxSMR;
for(let env=1;env<=5;env++){
if(targetEnv&&env!==targetEnv)continue;
for(let fMR=1;fMR<=12;fMR++){
if(!matchesOnlyMonFloor(env,fMR,conds.onlyMon))continue;
for(let smr=smrStart;smr<=smrEnd;smr++)if(fMR>=smr&&fMR<=floorMRAt(smr,maxFloor))return true;
}
}
return false;
});
}
function getDispItem(enName){let trans=i18nDict['I_'+enName];return trans?String(trans).split('(')[0]:enName;}
const ITEMS_MILLIONAIRE=["Hero spear","Pruning knife","Wyrmwand","Wizardly whip","Beast claws","Attribeauty","Heavy hatchet","Megaton hammer","Pentarang","Metal slime sword","Metal slime spear"];
const ITEMS_MILLIONAIRE_BOX3=ITEMS_MILLIONAIRE.slice(0,7);
const ITEMS_S_WEAPONS=["Stardust sword","Poker","Deft dagger","Bright staff","Gringham whip","Knockout rod","Dragonlord claws","Critical fan","Bad axe","Groundbreaker","Meteorang","Angel's bow"];
const ITEMS_METAL_SLIME=["Metal slime sword","Metal slime spear","Metal slime shield","Metal slime armour","Metal slime helm","Metal slime gauntlets","Metal slime sollerets"];
const ITEM_GROUPS=new Map([['Millionaire',ITEMS_MILLIONAIRE],['S weapon',ITEMS_S_WEAPONS],['Metasla',ITEMS_METAL_SLIME]]);
function expandItemGroup(v){return ITEM_GROUPS.get(v)||[v];}
function getChestRanksForItems(itemNames){
const ranks=[],want=new Set(itemNames);
for(let r=1;r<=10;r++){
for(let i=TableO[r-1];i<TableO[r];i++)if(want.has(TableR[TableQ[i]][0])){ranks.push(r);break;}
}
return ranks;
}
const chestRankFilter=(chestRanks,off)=>(ranks,conds)=>filterMapRanksBySMRAndChest(ranks,conds,[chestRanks],off);
function filterMapRanksBySMRAndChest(ranksToSearch,conds,chestRankGroups,targetFloorOffset){
return ranksToSearch.filter(rank=>{
const info=getRankSMRInfo(rank,conds);
if(!info)return false;
if(!chestRankGroups||chestRankGroups.length===0)return true;
let minFloor=0,maxFloor=info.maxFloorCount-1;
if(targetFloorOffset!=null){
minFloor=maxFloor=targetFloorOffset*4;
if(info.maxFloorCount<=minFloor)return false;
}
const minNum=floorMRAt(info.minSMR,minFloor),maxNum=floorMRAt(info.maxSMR,maxFloor);
return chestRankGroups.every(group=>group.some(r=>rankCanDropInMRRange(r,minNum,maxNum)));
});
}
const DEFAULT_USER_DEFT=999;
function calcDeftness(at){
const raw=Math.ceil(at/32768*100-2)*20;
return raw<=0?0:raw>999?1000:raw;
}
function formatDeftness(at){
const deft=calcDeftness(at);
const color=deft>=1000?'#f44':deft<=1?'#888':'#39C5BB';
const label=deft>=1000?'1000':deft<=0?'1':deft.toString();
return{deft,color,label};
}
function siFormatAT(val){
if(val<-2)return'⊖';
if(val>970)return'⊕';
return val;
}
const atPopIndex=n=>35+29*n;
function advanceATRng(seed,steps){
let rng=seed>>>0;
for(let i=0;i<steps;i++)rng=lcg(rng);
return rng;
}
function getATPair(seed,N){
const s=advanceATRng(seed,N);
return{atN:atFromRng(s),atN1:atFromRng(lcg(s))};
}
const DEFAULT_RARE_RATE=256,DEFAULT_NORMAL_RATE=128;
function dropATThreshold(inverseRate){return inverseRate>0?Math.floor(32768/inverseRate):-1;}
function thiefATThreshold(inverseRate,level){if(!(inverseRate>0)||!(level>0))return-1;return Math.floor(32767/Math.floor(inverseRate*100/level))+1;}
function passesATThreshold(at,threshold){return at<=threshold;}
function formatATPtnHTML(extractLen,step,valsBuffer,hb){
const out=[];
for(let i=extractLen-1;i>=0;i--){
const v=valsBuffer[(step-i)%10];
out.push((hb&(1<<i))!==0?`<strong style="color:#f44;">${v}</strong>`:`<span style="color:#666;">${v}</span>`);
}
return out.join(', ');
}
function scanSeedForAtPattern(seed,maxSteps,threshold,pType,minStart){
const valsBuffer=new Int32Array(10),rows=AT_PATTERN_TABLES[pType]||[],foundByStart=new Map();
const noLowerBound=maxSteps<=50,effMinStart=noLowerBound?1:minStart;
let rng=seed,historyBits=0,validCount=0;
for(let step=1;step<=maxSteps;step++){
rng=lcg(rng);
const val=atFromRng(rng);
if(!noLowerBound&&step<38)continue;
historyBits=((historyBits<<1)|(passesATThreshold(val,threshold)?1:0))&1023;
valsBuffer[step%10]=val;
validCount++;
for(const row of rows){
if(validCount<row.length||!row.accept[historyBits&row.mask])continue;
const startStep=step-row.length+1;
if(startStep>=effMinStart&&!foundByStart.has(startStep)){
foundByStart.set(startStep,{start:startStep,valsHtml:formatATPtnHTML(row.length,step,valsBuffer,historyBits)});
}
}
}
return{foundOffsets:[...foundByStart.values()].sort((a,b)=>a.start-b.start)};
}
function LocaHtmlFromData(locData,conds){
if(!locData||locData.outputOrder.length===0)return"";
const{location,baseQ,valid}=getLocationBQFilters(conds);
if(!valid)return"";
const matchedLocs=[];
for(const o of locData.outputOrder)if(matchesLocationBQ(locData,o.location,location,baseQ))matchedLocs.push(hex2(o.location));
return matchedLocs.length>0
?`<span class="loc-tag">${matchedLocs.join(' / ')}</span>`:"";
}
function getLocHtmlCached(seed,targetRankKey,conds){
const locData=getLocDataCached(seed,targetRankKey);
return locData?LocaHtmlFromData(locData,conds):"";
}
function matchReqBoxes(counts,reqBox){
const boxStr=[];
for(let r=10;r>=1;r--){
if(reqBox[r]>0){
if(counts[r-1]!==reqBox[r])return null;
boxStr.push(`${CHEST_RANK[r]}${reqBox[r]}`);
}
}
return boxStr.join(' ');
}
function ChestHtml(engine,conds){
if(!conds.hasBoxCond)return"";
const boxText=matchReqBoxes(engine._details2,conds.reqBox);
return boxText===null?null:`<span class="chest-req">${boxText}</span>`;
}
const fmtStep=v=>Number.isInteger(v)?''+v:v.toFixed(1);
const fmtStepD=v=>v==null?'—':fmtStep(v);
const minAstar=arr=>{const m=Math.min(...arr.map(v=>v==null?Infinity:v));return m===Infinity?null:m;};
const specialTagHtml=s=>`<span class="sp-tag">${s}</span>`;
const seedTagHtml=(seed,size)=>`<span style="color:#ffd700;font-weight:bold${size?`;font-size:${size}px;`:''}">${hex4(seed)}</span>`;
const rankTagHtml=rStr=>`<span class="c888">(Rank ${rStr})</span>`;
function buildSeedCardHtml({searchEngine,seed,rStr,targetRankKey,conds,boxHtml,specialHitDetails,anomalyDetails,mid='',tail=''}){
const locHtml=getLocHtmlCached(seed,targetRankKey,conds);
const specialHtml=specialHitDetails.length>0?`<div class="mt4">${specialHitDetails.map(specialTagHtml).join('<br>')}</div>`:'';
const anomalyHtml=anomalyDetails.length>0?`<div class="an-list">${anomalyDetails.join('')}</div>`:'';
return`${seedTagHtml(seed)}${rankTagHtml(rStr)}<br>
<span style="color:#0ff;font-size:11px">${dispName(searchEngine)}</span>${locHtml}${mid}
<div class="mt4">${boxHtml}</div>${specialHtml}${anomalyHtml}${tail}`;
}
const matchJumpFloor=(elistResult,anomResult)=>elistResult.jumpToFloor!==-1?elistResult.jumpToFloor:anomResult.jumpToFloor;
function buildAtOffsetsHtml(foundOffsets){
return foundOffsets.map(o=>`<span class="at-offset">AT +${o.start} <span class="c888">[${o.valsHtml}]</span></span>`).join('<br>');
}
function buildBattleAtDiffsHtml(foundOffsets,N,deft,userDeft){
const context=battleATContext(N,deft,userDeft);
const lines=foundOffsets.map(o=>{
const{d1,d2,d4}=battleATBudgets(context,o.start);
return`<span class="at-dynamic-battle" data-target="${o.start}" style="font-size:11px;text-shadow:0 0 2px rgba(255,170,0,0.5);">${siFormatAT(d1)} / ${siFormatAT(d2)} / ${siFormatAT(d4)}</span>`;
}).join(`<br><span style="color:transparent;font-size:11px;">${H06} </span>`);
return`<span style="color:#fa0;margin-left:12px;font-size:11px;">${H06} ${lines}</span>`;
}
function buildAtInfoCardHtml(seed,N,atN,atN1,diffsHtml){
const{color:deftColor,label:deftLabel}=formatDeftness(atN1);
return`<div class="at-m-card" data-seed="${seed}" style="margin-top:4px;padding:5px 8px;background:#0a1a1a;border:1px solid #055;border-radius:3px;">
<span style="color:#4c4;font-size:11px;"><span class="at-m-atn-label">AT[${N}]: </span><span class="at-m-atval">${atN}</span></span>
<strong class="at-dynamic-mon" data-at="${atN}" style="color:#f8f;margin-left:8px;font-size:11px;text-shadow:0 0 2px rgba(255,136,255,0.5);"></strong>
<br><span class="at-m-deft" style="color:${deftColor};display:inline-block;margin-top:4px;font-size:11px;">${G18} ${deftLabel}</span>${diffsHtml}</div>`;
}
function buildAtPatternBoxHtml(patternName,probText,offsetsHtml){return`<div style="margin-top:4px;padding:4px 8px;background:#111;border:1px solid #333;border-radius:4px;"><span style="color:#fa0;font-size:11px;font-weight:bold;">${patternName} (${probText})</span><br>${offsetsHtml}</div>`;}
const SI_PATTERN_INDICES=Object.fromEntries(AT_O.map(([k,,p])=>[k,p]));
const isNormalDropPattern=key=>AT_O.some(o=>o[0]===key&&o[3]);
function rollDropSlot(nextAT,rareThreshold,normalThreshold){
const rareVal=nextAT(),rareHit=passesATThreshold(rareVal,rareThreshold);
const normalVal=rareHit?null:nextAT();
return{rareVal,rareHit,normalVal,normalHit:normalVal!==null&&passesATThreshold(normalVal,normalThreshold)};
}
function forEachDropSlot(gSize,tLevels,visit){
for(let bk=0;bk<=4;bk++){
if(bk&&!(tLevels[bk-1]>0))continue;
for(let m=0;m<gSize;m++)visit(m,bk);
}
}
function dropRarities(hexes){
const mds=hexes.map(hx=>MONSTER_DB[hx]);
return{rare:mds.map(md=>md?md.d[3]:256),norm:mds.map(md=>md?md.d[1]:128)};
}
function buildDropSlots(gSize,rRarity,nRarity,tLevels){
const rate=(rates,i)=>Array.isArray(rates)?(rates[i]!==undefined?rates[i]:rates[0]):rates;
const threshold=(rates,m,bk)=>bk?thiefATThreshold(rate(rates,m),tLevels[bk-1]):dropATThreshold(rate(rates,m));
const slots=[];
forEachDropSlot(gSize,tLevels,(m,bk)=>{
slots.push({gIdx:m,bk,rareThreshold:threshold(rRarity,m,bk),normalThreshold:threshold(nRarity,m,bk)});
});
return slots;
}
function simulateDropSlots(startRng,slots,recordSeq){
let rng=startRng>>>0,rngCount=0;
const seq=[],rareHits=[],normHits=[];
const nextAT=()=>{rng=lcg(rng);rngCount++;return atFromRng(rng);};
for(const slot of slots){
const first=rngCount+1,{gIdx,bk}=slot;
const draw=rollDropSlot(nextAT,slot.rareThreshold,slot.normalThreshold);
if(draw.rareHit)rareHits.push(first);
if(draw.normalHit)normHits.push(first+1);
if(recordSeq){
const row=(isR,val,red)=>({val,red,gIdx,isR,bk,
type:bk?`Book${bk} Group${gIdx+1} (${isR?'R':'N'})`:`Group${gIdx+1} Drop (${isR?'R':'N'})`});
seq.push(row(true,draw.rareVal,draw.rareHit));
if(draw.normalVal!==null)seq.push(row(false,draw.normalVal,draw.normalHit));
}
}
return{seq,rareHits,normHits};
}
function compileATPattern(patterns,normal){
return[...new Set(patterns.map(p=>p[p.length-1]))].sort((a,b)=>a-b).map(length=>{
const candidates=patterns.filter(p=>p[p.length-1]===length),accept=new Uint8Array(1<<length);
for(let bits=0;bits<accept.length;bits++){
let at=0;const hits=[];
const nextAT=()=>{const pos=at++;return pos<length&&(bits&(1<<(length-1-pos)))?0:1;};
while(at<length){
const first=at+1,draw=rollDropSlot(nextAT,0,0);
if(normal?draw.normalHit:draw.rareHit)hits.push(first+(normal?1:0));
}
accept[bits]=siMatchesPattern(hits,candidates)?1:0;
}
return{length,mask:(1<<length)-1,accept};
});
}
const AT_PATTERN_TABLES=Object.fromEntries(Object.entries(SI_PATTERN_INDICES).map(([key,patterns])=>[AT_PAT[key],compileATPattern(patterns,isNormalDropPattern(key))]));
function scanDropPatternStarts(seed,key,slots,firstStart,lastStart,limit){
const patterns=SI_PATTERN_INDICES[key];
if(!patterns||firstStart>lastStart||limit<1)return[];
const normal=isNormalDropPattern(key),out=[];
let rng=advanceATRng(seed,firstStart-1);
for(let start=firstStart;start<=lastStart;start++){
const sim=simulateDropSlots(rng,slots,false);
if(siMatchesPattern(normal?sim.normHits:sim.rareHits,patterns)){
out.push({start,simulation:simulateDropSlots(rng,slots,true)});
if(out.length>=limit)break;
}
rng=lcg(rng);
}
return out;
}
function siMatchesPattern(hits,patterns){
if(!patterns)return false;
next:for(const p of patterns){
if(hits.length<p.length)continue;
for(let i=0;i<p.length;i++)if(hits[i]!==p[i])continue next;
return true;
}
return false;
}
function initItemI18n(){
TableR.forEach(pair=>{i18nDict['I_'+pair[0]]=T(pair[0],pair[1]);});
Object.assign(i18nDict,{"I_Millionaire":T("Millionaire","大富豪"),"I_S weapon":T("S weapon","S武器")});
}
const SEED_SETUP={
ultimate:(engine,job)=>{
engine.trackOverflow=(job.conds.anomaly==='softlock'||job.conds.anomaly==='ghost');
job._onlyMonExpectedStr=buildOnlyMonExpectedStr(job.conds);
},
item:null,
multibug:(engine,job)=>{job._onlyMonExpectedStr=buildOnlyMonExpectedStr(job.conds);},
fastest:(engine,job)=>{
SEED_SETUP.ultimate(engine,job);
engine.force_16_floors=(job.params.fastestMode==='maxtile');
}
};
const CHEST_TIMER_OFFSET=5;
const meetsQuickloadBasicReq=(eng,p,conds)=>eng.floorCount>=(p.isB9F?9:3)&&filterMapRanksBySMRAndChest([eng.MapRank],conds,[p.chestRanks],p.isB9F?2:0).length>0;
const ITEM_BASIC_REQS={
free:(eng,p)=>eng.floorCount>=p.reqFloorCount,
quickload:meetsQuickloadBasicReq,
quickload9:meetsQuickloadBasicReq,
quickload9all:(eng,p,conds)=>eng.floorCount>=2&&filterMapRanksBySMRAndChest([eng.MapRank],conds,[p.chestRanks],null).length>0,
third:(eng,p,conds)=>eng.floorCount>=(p.isS3?14:4)&&filterMapRanksBySMRAndChest([eng.MapRank],conds,[p.chestRanks],p.isS3?3:0).length>0,
jfire:eng=>eng.monsterRank===9&&eng.floorCount>=9,
tk:eng=>eng.floorCount>=3,
};
const QL_MARK_5={sec:0,mk:'⑤',mkColor:'#7fd4ff'},QL_MARK_9={sec:4,mk:'⑨',mkColor:'#b19cd9'};
const getQuickloadMark=(p)=>(p.qlSec===0?QL_MARK_5:QL_MARK_9);
const QL_SOLO={sec:1,mk:STR_SOLO,mkColor:'#f9b'},QL_PARTY={sec:2,mk:STR_PARTY,mkColor:'#ffd700'};
function scanQuickloadFloors(eng,p,modeA,modeB){
const checkSet=new Set(p.checkItems),hitTypes=[],multi=[];
const useB10=!!(p.checkB10&&p.isB9F);
let firstHitFloor=-1,astarBoxes=null,astarFloor=-1;
for(const f of useB10?[8,9]:p.targetFloors){
if(f>=eng.floorCount)continue;
const prefixStr=(p.isB9F&&!useB10)?'B9F ':`B${f+1}F `;
let boxes=null,fHtml='';
for(let i=0;i<2;i++){
const mode=i===0?modeA:modeB;
if(!mode)break;
const names=eng.getFloorItemNames(f,mode.sec),hitIdx=[];
for(let b=0;b<names.length;b++)if(checkSet.has(names[b]))hitIdx.push(b);
if(hitIdx.length<p.reqCount)continue;
const line=`<span style="color:${mode.mkColor};font-size:11px">${prefixStr}${mode.mk} x${hitIdx.length}</span>`;
hitTypes.push(line);
fHtml=fHtml?fHtml+'<br>'+line:line;
if(boxes===null)boxes=hitIdx;
}
if(boxes===null)continue;
if(firstHitFloor===-1){
firstHitFloor=f;
if(p.wantAstar){astarFloor=f;astarBoxes=boxes;}
}
if(useB10)multi.push({floor:f,displayHtml:fHtml,astar:calcSameFloorChestChainCost(eng,f,boxes),isB10:f===9,isX3:boxes.length>p.reqCount});
}
if(useB10)return multi.length>0?{isHit:true,multi}:{isHit:false};
if(hitTypes.length===0)return{isHit:false};
const res={isHit:true,jumpFloor:firstHitFloor,displayHtml:hitTypes.join('<br>')};
if(astarBoxes){
res.astar=calcSameFloorChestChainCost(eng,astarFloor,astarBoxes);
if(astarBoxes.length>p.reqCount)res.astarX3=true;
}
return res;
}
function scanWpFirstTwo(eng,p,fIdx,uniSec,wpSet,soloColor,hits,soloIdx,partyIdx){
const soloNames=eng.getFloorItemNames(fIdx,uniSec==null?1:uniSec);
const partyNames=uniSec==null?eng.getFloorItemNames(fIdx,2):soloNames;
let found=false;
const limit=Math.min(2,soloNames.length);
for(let b=0;b<limit;b++){
const s=soloNames[b],pp=partyNames[b];
const sHit=wpSet.has(s),pHit=wpSet.has(pp);
if(!sHit&&!pHit)continue;
const t=uniSec!=null?`${uniSec+CHEST_TIMER_OFFSET}s`:(sHit&&pHit)?STR_BOTH:(pHit?STR_PARTY:STR_SOLO);
const color=uniSec!=null?getQuickloadMark(p).mkColor:t===STR_PARTY?"#ffd700":soloColor;
const rName=CHEST_RANK[eng.getBoxInfo(fIdx,b).rank]||'?';
hits.push(`<span style="color:${color};font-size:11px">B${fIdx+1}F ${rName}${b+1}: ${getDispItem(pHit?pp:s)} (${t})</span>`);
if(sHit)soloIdx.push(b);
if(pHit)partyIdx.push(b);
found=true;
}
return found;
}
const JFIRE_WP_SET=new Set(["Sainted soma"]);
function getWpChestCases(wpPartyIdx,wpSoloIdx){
const same=wpPartyIdx.length===wpSoloIdx.length&&wpPartyIdx.every((v,i)=>v===wpSoloIdx[i]);
if(same)return wpPartyIdx.length?[wpPartyIdx]:[];
const cs=[];
if(wpPartyIdx.length)cs.push(wpPartyIdx);
if(wpSoloIdx.length)cs.push(wpSoloIdx);
return cs;
}
function setWpTargetAstar(eng,o,wpFloor,fIdx,wpPartyIdx,wpSoloIdx){
const d=eng.di[fIdx],tgt=[{g:fIdx,gx:d[17],gy:d[18]}];
const vals=getWpChestCases(wpPartyIdx,wpSoloIdx).map(bx=>calcCrossFloorChestRouteCost(eng,wpFloor,bx,tgt));
o.astar=minAstar(vals);
if(vals.length===2)o.astarText=`${fmtStepD(vals[0])} / ${fmtStepD(vals[1])}`;
}
function checkTKThirdChest(eng,floor,checkSec,laterSec,targets,laterTargets){
let valid=false,item="",rank="";
if(eng.floorCount>floor&&eng.getBoxCount(floor)>=3){
item=eng.getBoxItem(floor,2,checkSec)[0];
rank=CHEST_RANK[eng.getBoxInfo(floor,2).rank]||'?';
valid=targets.includes(item)&&!laterTargets.includes(eng.getBoxItem(floor,2,laterSec)[0]);
}
return{valid,item,rank};
}
const DUNGEON_CHECKERS={
free:(eng,p)=>{
const groupHits=[],used=new Map();
for(const g of p.groups){
const f=g.floor-1;
if(f>=eng.floorCount)return{isHit:false};
const bCount=eng.getBoxCount(f);
let gHtmlStr=null;
for(let b=0;b<bCount&&gHtmlStr===null;b++){
if((g.boxIdx===0||g.boxIdx===1||g.boxIdx===2)?b!==g.boxIdx:g.boxIdx===3&&b>=2)continue;
const rank=eng.getBoxInfo(f,b).rank;
if(g.rank>0&&rank!==g.rank)continue;
const key=f+'_'+b,u=used.get(key);
if(!g.items&&g.timerVal===-1){
if(u)continue;
used.set(key,true);
gHtmlStr=`<span class="chest-hit">B${f+1}F ${CHEST_RANK[rank]}${b+1} `+'(Any)</span>';
continue;
}
if(u===true)continue;
const s0=g.timerVal===-1?0:Math.max(0,g.timerVal-CHEST_TIMER_OFFSET),s1=g.timerVal===-1?255:s0;
const itemSet=g.items&&(g.itemSet||(g.itemSet=new Set(g.items)));
for(let s=s0;s<=s1;s++){
if(u&&u.has(s))continue;
const itemEN=eng.getBoxItem(f,b,s)[0];
if(itemSet===null||itemSet.has(itemEN)){
if(u)u.add(s);else used.set(key,new Set([s]));
gHtmlStr=`<span class="chest-hit">B${f+1}F ${CHEST_RANK[rank]}${b+1} `+`(${s+CHEST_TIMER_OFFSET}s): ${getDispItem(itemEN)}</span>`;
break;
}
}
}
if(gHtmlStr===null)return{isHit:false};
groupHits.push(gHtmlStr);
}
return{isHit:true,jumpFloor:p.groups[0].floor-1,displayHtml:groupHits.join('<br>'),specialStyle:"1px solid #08c"};
},
quickload:(eng,p)=>scanQuickloadFloors(eng,p,QL_SOLO,QL_PARTY),
quickload9:(eng,p)=>scanQuickloadFloors(eng,p,getQuickloadMark(p)),
quickload9all:(eng,p)=>{
const{sec,mk,mkColor}=getQuickloadMark(p);
const checkSet=new Set(p.checkItems),anchorSet=new Set(p.anchorFloors||[]),hitFloors=[];
let anchorHit=false;
for(let f=0;f<eng.floorCount;f++){
const names=eng.getFloorItemNames(f,sec);
let cnt=0;
for(let b=0;b<names.length;b++)if(checkSet.has(names[b]))cnt++;
const isAnchor=anchorSet.has(f);
if(cnt>=(isAnchor?p.anchorThreshold:p.otherThreshold)){
hitFloors.push({f,cnt});
if(isAnchor)anchorHit=true;
}
}
const oneOK=!p.needOneWith||hitFloors.some(h=>h.cnt>=p.needOneWith);
if(hitFloors.length<2||(anchorSet.size>0&&!anchorHit)||!oneOK)return{isHit:false};
const parts=hitFloors.map(h=>`<span style="color:${mkColor};font-size:11px">B${h.f+1}F ${mk} x${h.cnt}</span>`);
return{isHit:true,jumpFloor:hitFloors[0].f,displayHtml:parts.join('<br>')};
},
third:(eng,p)=>{
const[f1,f2]=p.targetFloors;
if(eng.getBoxCount(f1)<3||eng.getBoxCount(f2)<3)return{isHit:false};
if(p.isS3&&(eng.getBoxInfo(f1,2).rank!==10||eng.getBoxInfo(f2,2).rank!==10))return{isHit:false};
const p1=eng.getBoxItem(f1,2,2)[0],p2=eng.getBoxItem(f2,2,2)[0];
const r1=CHEST_RANK[eng.getBoxInfo(f1,2).rank]||'?',r2=CHEST_RANK[eng.getBoxInfo(f2,2).rank]||'?';
if(!p.checkItems.includes(p1)||!p.checkItems.includes(p2))return{isHit:false};
const res={
isHit:true,jumpFloor:f1,
displayHtml:`<span style="color:${p.colorStyle};font-size:11px">B${f1+1}F ${r1}3: ${getDispItem(p1)}<br>B${f2+1}F ${r2}3: ${getDispItem(p2)}</span>`
};
if(p.wantAstar){
const d1=eng.di[f1],d2=eng.di[f2];
const sumLegs=(...legs)=>legs.some(v=>v==null)?null:legs.reduce((a,b)=>a+b,0);
const prefix=calcWalkCostUpToFloor(eng,f1);
const forward=sumLegs(
prefix,
calcPointWalkCost(eng,f1,d1[4],d1[5],d1[17],d1[18]),
calcCrossFloorLegCost(eng,f1,d1[17],d1[18],f2,d2[17],d2[18])
);
const reverse=sumLegs(
prefix,
calcCrossFloorLegCost(eng,f1,d1[4],d1[5],f2,d2[17],d2[18]),
calcCrossFloorLegCost(eng,f2,d2[17],d2[18],f1,d1[17],d1[18])
);
const vals=[forward,reverse];
res.astar=minAstar(vals);
res.astarText=vals.map(fmtStepD).join(' / ');
res.astarTitle=''+T('Forward / Reverse full A* route','順走 / 逆走完整 A* 路線','順走 / 逆走の完全 A* ルート');
}
return res;
},
jfire:(eng,p)=>{
const uniSec=p.qlSec;
const shift=uniSec==null?0:uniSec-2;
const SOMA="Sainted soma",ELIXIR="Sage's elixir";
const scanWp=(wpFloor,thirdFloors,chooseShortest)=>{
if(wpFloor>=eng.floorCount)return null;
const wpBoxCount=eng.getBoxCount(wpFloor);
const wpHits=[],wpSoloIdx=[],wpPartyIdx=[];
const wpMet=scanWpFirstTwo(eng,p,wpFloor,uniSec,JFIRE_WP_SET,"#f9d",wpHits,wpSoloIdx,wpPartyIdx);
if(!wpMet||(wpBoxCount>=3&&eng.getBoxItem(wpFloor,2,2+shift)[0]===SOMA))return null;
const targets=[];
for(const fIdx of thirdFloors){
if(fIdx>=eng.floorCount||eng.getBoxCount(fIdx)<3||eng.getBoxInfo(fIdx,2).rank!==10)continue;
const pItem=eng.getBoxItem(fIdx,2,2+shift)[0];
if(pItem!==SOMA&&pItem!==ELIXIR)continue;
const target={floor:fIdx,det:`B${fIdx+1}F S3: ${getDispItem(pItem)}`};
if(p.wantAstar)setWpTargetAstar(eng,target,wpFloor,fIdx,wpPartyIdx,wpSoloIdx);
targets.push(target);
}
if(targets.length===0)return null;
let best=targets[0];
if(chooseShortest&&p.wantAstar){
const cost=t=>t.astar==null?Infinity:t.astar;
for(let i=1;i<targets.length;i++)if(cost(targets[i])<cost(best))best=targets[i];
}
const res={isHit:true,jumpFloor:wpFloor,displayHtml:`${wpHits.join('<br>')}<br><span class="route-note">${best.det}</span>`};
if(p.wantAstar){
res.astar=best.astar;
if(best.astarText!==undefined)res.astarText=best.astarText;
}
return res;
};
const main=scanWp(8,[8,9],false);
if(!p.wantAstar)return main||{isHit:false};
const extra=scanWp(9,[8,9,10],true);
const multi=[];
if(main)multi.push(Object.assign({floor:8,isJfireB10:false},main));
if(extra)multi.push(Object.assign({floor:9,isJfireB10:true},extra));
return multi.length>0?{isHit:true,multi}:{isHit:false};
},
tk:(eng,p)=>{
const wpSet=new Set(p.wpTargets),wpHits=[],wpSoloIdx=[],wpPartyIdx=[];
const uniSec=p.qlSec;
const shift=uniSec==null?0:uniSec-2;
const checkWp=(fIdx)=>fIdx<eng.floorCount&&scanWpFirstTwo(eng,p,fIdx,uniSec,wpSet,"#f9b",wpHits,wpSoloIdx,wpPartyIdx);
if(p.isMonsterBox){
if(!checkWp(2)||!(eng.floorCount>2&&eng.getBoxCount(2)>=3))return{isHit:false};
const b3Rank=CHEST_RANK[eng.getBoxInfo(2,2).rank]||'?';
for(let s=p.minSec+shift;s<=p.maxSec+shift;s++){
if(eng.getBoxItem(2,2,s)[0]!==p.targetItem)continue;
const matDet=`B3F ${b3Rank}3 (${s+CHEST_TIMER_OFFSET}s): ${getDispItem(p.targetItem)}`;
const res={isHit:true,jumpFloor:2,displayHtml:`${wpHits.join('<br>')}<br><span style="color:#f66;font-size:11px;font-weight:bold;">${matDet}</span>`,specialStyle:"1px solid #f66"};
if(p.wantAstar)setWpTargetAstar(eng,res,2,2,wpPartyIdx,wpSoloIdx);
return res;
}
return{isHit:false};
}
const wpFloor=checkWp(2)?2:checkWp(3)?3:-1;
if(wpFloor===-1)return{isHit:false};
const strict=p.strictMatTargets,targetsFor=fl=>p.isMillionaire&&wpFloor!==fl?p.broadMatTargets:strict;
const checkSec=(p.isMillionaire?2:8)+shift;
const labelText=p.isMillionaire?"":`(${checkSec+CHEST_TIMER_OFFSET}s)`;
const b3=checkTKThirdChest(eng,2,checkSec,20+shift,targetsFor(2),strict);
const b4=checkTKThirdChest(eng,3,checkSec,20+shift,targetsFor(3),strict);
if(!b3.valid&&!b4.valid)return{isHit:false};
const c2Met=b3.valid&&b4.valid;
const det=(name,c)=>`${name} ${c.rank}3 ${labelText}: ${getDispItem(c.item)}`;
const matDet=c2Met?det('B3F',b3)+'<br>'+det('B4F',b4):b3.valid?det('B3F',b3):det('B4F',b4);
const res={isHit:true,jumpFloor:wpFloor,displayHtml:`${wpHits.join('<br>')}<br><span class="route-note">${matDet}</span>`,specialStyle:c2Met?"1px solid #fa0":""};
if(p.wantAstar){
const t3=b3.valid?{g:2,gx:eng.di[2][17],gy:eng.di[2][18]}:null;
const t4=b4.valid?{g:3,gx:eng.di[3][17],gy:eng.di[3][18]}:null;
const cost=(bx,tgts)=>calcCrossFloorChestRouteCost(eng,wpFloor,bx,tgts);
const cases=getWpChestCases(wpPartyIdx,wpSoloIdx);
if(cases.length===1){
if(c2Met){
const a3=cost(cases[0],[t3]),a4=cost(cases[0],[t4]),ab=cost(cases[0],[t3,t4]);
res.astar=minAstar([a3,a4,ab]);
res.astarText=`${fmtStepD(a3)} / ${fmtStepD(a4)} / ${fmtStepD(ab)}`;
}else{
res.astar=cost(cases[0],[t3||t4]);
}
}else if(cases.length===2){
const vals=cases.map(bx=>c2Met?minAstar([cost(bx,[t3]),cost(bx,[t4]),cost(bx,[t3,t4])]):cost(bx,[t3||t4]));
res.astar=minAstar(vals);
res.astarText=`${fmtStepD(vals[0])} / ${fmtStepD(vals[1])}`;
}
}
return res;
}
};
function countFloorTiles(eng,f){
const di=eng.di[f];
const W=di[2],H=di[3];
if(W<=0||H<=0)return 0;
let count=0;
for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(isMainWalkable(di[(y<<4)+x+792]))count++;}
return count;
}
const MAXTILE_DIMS=[16,15,14,13,12,11,10];
const MAXTILE_REP_FLOORS=[0,4,8,12];
const MAXTILE_CHEST_VARIANT_FLOORS=[2,3];
const MAXTILE_EDGE_FLOORS=[1,2,3,5,6,7,9,10,11,13,14,15];
function listMetricSampleFloors(eng,includeChestVariants,edgeSeed){
const floors=MAXTILE_REP_FLOORS.slice();
if(includeChestVariants)floors.push(...MAXTILE_CHEST_VARIANT_FLOORS);
if(eng.MapSeed===edgeSeed)floors.push(...MAXTILE_EDGE_FLOORS);
return[...new Set(floors)];
}
function findFloorMaxChamberArea(eng,f){
const a=getFloorAnomalies(eng,f);
let mx=0;for(const s of a.isolatedRegions)if(s>mx)mx=s;
return mx>=3?mx:null;
}
function countFloorGhostStairs(eng,f){
const c=scanGhostStairs(eng.di[f]);
return c>0?c:null;
}
function collectMetricPerFloor(eng,metricFn,includeChestVariants,edgeSeed){
const out=[],fc=eng.floorCount;
for(const f of listMetricSampleFloors(eng,includeChestVariants,edgeSeed)){
if(f>=fc)continue;
const di=eng.di[f];const W=di[2],H=di[3];
if(W<=0||H<=0||W!==H||!MAXTILE_DIMS.includes(W))continue;
const val=metricFn(eng,f);
if(val!==null&&val!==undefined)out.push({f,val,dim:W+'x'+H});
}
return out;
}
function buildFastestMapHtml(eng,hideFloors,upToFloor){
const fcAll=eng.floorCount;if(fcAll<=0)return null;
const hasLimit=upToFloor>=0;
const limit=hasLimit?Math.min(upToFloor,fcAll):fcAll;
const pf=new Array(limit);let sum=0;
for(let f=0;f<limit;f++){const c=calcFloorWalkCost(eng,f);if(c===null)return null;pf[f]=c;sum+=c;}
let html=`<div class="mt4"><span style="color:#ffc90e;font-weight:bold;font-size:14px">${fmtStep(sum)}</span></div>`;
if(!hideFloors){
const floors=pf.map((c,f)=>{const isGoal=(!hasLimit&&f===limit-1);return`<span style="color:${isGoal?'#fc6':'#9ab'}">B${f+1}F${isGoal?'✦':''}<b style="color:#cde">${fmtStep(c)}</b></span>`;}).join('<span style="color:#445"> · </span>');
html+=`<div style="margin-top:3px;font-size:11px;font-family:monospace;line-height:1.7">${floors}</div>`;
}
return{html,cost:sum};
}
function needsMapGeneration(conds,searchOnlyWithD){
return!!(conds.hasBoxCond||conds.elist||conds.onlyMon||searchOnlyWithD||conds.anomaly!=="");
}
const searchYieldStride=needMap=>needMap?250:1000;
function evaluateMapSearchConditions(engine,seed,targetRankKey,conds,searchFilterLoc,searchOnlyWithD,onlyMonExpectedStr){
engine.calculateDetail(true);
if(!checkUltimateCondsMatch(engine,seed,targetRankKey,conds,searchFilterLoc))return null;
if(!checkOnlyMonPossible(engine,conds))return null;
if(needsMapGeneration(conds,searchOnlyWithD))engine.createDungeonDetail();
const boxHtml=ChestHtml(engine,conds);
if(boxHtml===null)return null;
const elistResult=checkElistAndD(engine,conds,searchOnlyWithD,onlyMonExpectedStr);
if(!elistResult.match)return null;
const anomResult=checkAnomalies(engine,conds);
if(!anomResult.match)return null;
return{boxHtml,elistResult,anomResult};
}
const SEED_PROCESSORS={
ultimate:(searchEngine,seed,rStr,targetRankKey,job)=>{
const conds=job.conds;
const match=evaluateMapSearchConditions(searchEngine,seed,targetRankKey,conds,
job.searchFilterLoc,job.params.searchOnlyWithD,job._onlyMonExpectedStr);
if(!match)return null;
const{boxHtml,elistResult,anomResult}=match;
const jumpFloor=matchJumpFloor(elistResult,anomResult);
if(job.bySeed)return{seed,rStr,hasD:elistResult.hasMatchedD,jumpFloor,
fc:searchEngine.floorCount,name:dispName(searchEngine),ghost:anomResult.ghost,box:boxHtml,sp:elistResult.specialHitDetails};
const html=buildSeedCardHtml({searchEngine,seed,rStr,targetRankKey,conds,boxHtml,
specialHitDetails:elistResult.specialHitDetails,anomalyDetails:anomResult.anomalyDetails});
return{seed,rStr,html,hasD:elistResult.hasMatchedD,jumpFloor};
},
multibug:(searchEngine,seed,rStr,targetRankKey,job)=>{
const conds=job.conds;
const cond_elist=conds.elist;
const cond_only_mon=conds.onlyMon;
const _onlyMonExpectedStr=job._onlyMonExpectedStr;
const{requireFloorIncrease,requireBugFloorHit,searchOnlyWithD,effectiveElistCond,isCombinedSearch}=job.params;
searchEngine.multibug_offset=0;
searchEngine.force_16_floors=false;
searchEngine.calculateDetail(true);
if(!checkUltimateCondsMatch(searchEngine,seed,targetRankKey,conds,job.searchFilterLoc))return null;
const origFloors=searchEngine.floorCount,origBoss=dispBoss(searchEngine),origName=dispName(searchEngine);
searchEngine.multibug_offset=1;
searchEngine.calculateDetail();
const bugFloors=searchEngine.floorCount,bugBoss=dispBoss(searchEngine),bugName=dispName(searchEngine);
const isFloorIncreased=bugFloors>origFloors;
if(requireFloorIncrease&&!isFloorIncreased)return null;
searchEngine.multibug_offset=0;
searchEngine.force_16_floors=true;
searchEngine.calculateDetail();
try{
let boxHtml="";
if(conds.hasBoxCond){
const actualBoxCounts=[0,0,0,0,0,0,0,0,0,0];
for(let f=2;f<bugFloors;f++){
const d=searchEngine.di[f];
for(let b=0;b<d[8];b++)actualBoxCounts[d[9+b]-1]++;
}
const boxText=matchReqBoxes(actualBoxCounts,conds.reqBox);
if(boxText===null)return null;
boxHtml=`<div class="mt4"><span class="chest-req compact">${boxText}</span></div>`;
}
const envType=searchEngine._details[3],baseMR=searchEngine._details[2];
let foundSpecialFloors=[];
let specialHitCount=0;
let hasAnyD=false;
for(let f=4;f<16;f++){
const elistInfo=getFloorElistInfo(searchEngine,f);
if(elistInfo.dValue>0)hasAnyD=true;
let isElistHit=false,isOnlyHit=false;
if(elistInfo.state){
let floorHit=null;
if(!effectiveElistCond||effectiveElistCond==='MULTI_SPECIAL')isElistHit=true;
else{
floorHit=evalElistFloorHit(searchEngine,f,elistInfo,effectiveElistCond);
isElistHit=floorHit.isElistHit;
}
if(isCombinedSearch){
isOnlyHit=isElistHit&&!!floorHit&&getElistMonsterBadge(envType,floorMRAt(baseMR,f),floorHit.targetCount,cond_only_mon).isCombinedHit;
}else isOnlyHit=!cond_only_mon||elistInfo.state.includes(_onlyMonExpectedStr);
}
const isSpecialMatch=isElistHit&&isOnlyHit;
if(isSpecialMatch)specialHitCount++;
if(elistInfo.state||(searchOnlyWithD&&elistInfo.dValue>0)){
foundSpecialFloors.push({
floor:f+1,
isElistHit,
hex:elistInfo.hex,
state:elistInfo.state||EL_NORMAL,
dValue:elistInfo.dValue,
envType,
floorMR:floorMRAt(baseMR,f),
isSpecialMatch
});
}
}
if(requireBugFloorHit){
foundSpecialFloors=foundSpecialFloors.filter(info=>info.floor>origFloors&&info.floor<=bugFloors);
hasAnyD=foundSpecialFloors.some(info=>info.dValue>0);
specialHitCount=foundSpecialFloors.filter(info=>info.state!==EL_NORMAL).length;
if(foundSpecialFloors.length===0)return null;
}
const wantsSpecial=effectiveElistCond||cond_only_mon;
if(searchOnlyWithD&&!hasAnyD)return null;
if(searchOnlyWithD&&wantsSpecial&&effectiveElistCond!=='MULTI_SPECIAL'&&!foundSpecialFloors.some(info=>info.dValue>0&&info.isSpecialMatch))return null;
if(effectiveElistCond==='MULTI_SPECIAL'&&specialHitCount<2)return null;
if(wantsSpecial&&specialHitCount===0)return null;
const lowFloors=Math.min(origFloors,bugFloors);
const elistHtmlStr=foundSpecialFloors.map(info=>{
const stateColor=info.state===EL_NORMAL?"#888"
:info.floor<=lowFloors?"#4f4":info.floor<=origFloors?"#00a2e8":info.floor<=bugFloors?"#fa0":"#f7f";
let line=`<span class="at-offset">B${info.floor}F: [${info.hex}] <strong style="color:${stateColor};">${info.state}</strong>${makeDBadge(info.dValue)}</span>`;
const cls=classifyElistState(info.state);
const surviveCount=cls.kind==='reduced'?cls.count:0;
if(surviveCount>0&&(cond_elist===surviveCount.toString()||isCombinedSearch||(cond_elist==='SIZE_15'&&info.isElistHit))){
line+=getElistMonsterBadge(info.envType,info.floorMR,surviveCount,null).badge;
}
return line;
}).join('<br>');
const cachedLocData=peekLocDataCached(seed,targetRankKey);
const locHtml=cachedLocData?LocaHtmlFromData(cachedLocData,conds):"";
const bugIcon=isFloorIncreased?'📈':'';
let fastHtml='',fastCost;
if(job.params.fastFloor){
const hit=foundSpecialFloors.find(info=>info.isSpecialMatch);
if(!hit)return null;
const fastRes=buildFastestMapHtml(searchEngine,!job.params.fastFloor.showFloors,hit.floor-1);
if(fastRes===null)return null;
fastHtml=fastRes.html;
fastCost=fastRes.cost;
}
const html=`${seedTagHtml(seed,15)}${rankTagHtml(rStr)}<br>
<div style="background:#111;padding:4px 8px;border-radius:4px;margin:4px 0;border:1px solid #333;">
<span style="color:#aaa;font-size:11px">[Source] ${origName} | B${origFloors}F | ${origBoss}</span><br>
<span style="color:#f8f;font-size:11px">[Bug] ${bugName} | B${bugFloors}F | ${bugBoss} ${bugIcon}</span>
</div>${locHtml}${boxHtml}<div style="padding-top:2px;">${elistHtmlStr}</div>${fastHtml}`;
return fastCost===undefined?{seed,rStr,html,hasD:hasAnyD}:{seed,rStr,html,hasD:hasAnyD,sortCost:fastCost};
}finally{searchEngine.force_16_floors=false;}
},
item:(searchEngine,seed,rStr,targetRankKey,job)=>{
const conds=job.conds;
const p=job.params;
searchEngine.calculateDetail(true);
const basicReq=ITEM_BASIC_REQS[p.checker];
if(basicReq&&!basicReq(searchEngine,p,conds))return null;
if(!checkUltimateCondsMatch(searchEngine,seed,targetRankKey,conds,job.searchFilterLoc))return null;
searchEngine.createDungeonDetail();
const boxHtml=ChestHtml(searchEngine,conds);
if(boxHtml===null)return null;
const hitResult=DUNGEON_CHECKERS[p.checker](searchEngine,p);
if(!hitResult||!hitResult.isHit)return null;
const locHtml=getLocHtmlCached(seed,targetRankKey,conds);
const mapNameDisp=dispName(searchEngine);
const astarSpan=(text,attr='')=>` <span${attr} style="color:#ffc90e;font-size:11px;font-family:monospace;">${text}</span>`;
const buildHtml=(astarHtml,displayHtml)=>`${seedTagHtml(seed)}${rankTagHtml(rStr)}${astarHtml}<br>
<span style="color:#0ff;font-size:11px;margin-bottom:2px;display:inline-block;">${mapNameDisp}</span>${locHtml}
<div class="mt4">${boxHtml}</div><div class="mt4">${displayHtml}</div>`;
if(hitResult.multi){
return hitResult.multi.map((row)=>({seed,rStr,html:buildHtml(astarSpan(row.astarText!==undefined?row.astarText:fmtStepD(row.astar)),row.displayHtml),jumpFloor:row.floor,specialStyle:'',title:''+J01,sortCost:row.astar==null?1e9:row.astar,isB10:row.isB10,isJfireB10:!!row.isJfireB10,isX3:!!row.isX3}));
}
const astarHtml=hitResult.astarText!==undefined
?astarSpan(hitResult.astarText,hitResult.astarTitle?` title="${hitResult.astarTitle}"`:'')
:(hitResult.astar!==undefined?astarSpan(fmtStepD(hitResult.astar)):'');
const ret={seed,rStr,html:buildHtml(astarHtml,hitResult.displayHtml),jumpFloor:hitResult.jumpFloor||0,specialStyle:hitResult.specialStyle||'',title:''+J01};
if(hitResult.astar!==undefined)ret.sortCost=hitResult.astar==null?1e9:hitResult.astar;
if(hitResult.astarX3)ret.isX3=true;
return ret;
},
fastest:(searchEngine,seed,rStr,targetRankKey,job)=>{
const conds=job.conds;
const params=job.params;
const _fastMode=params.fastestMode;
searchEngine.calculateDetail(true);
if(_fastMode!=='maxtile'&&!checkUltimateCondsMatch(searchEngine,seed,targetRankKey,conds,job.searchFilterLoc))return null;
if(_fastMode==='map'&&!params.slowest&&searchEngine._details[0]===12&&parseInt(conds.boss)!==12)return null;
if(_fastMode!=='maxtile'&&!checkOnlyMonPossible(searchEngine,conds))return null;
searchEngine.createDungeonDetail();
if(_fastMode==='maxtile'){
const _metric=params.metricType||'maxtile';
const _edgeSeed=(params.metricEdgeSeed===undefined)?job.endSeed:params.metricEdgeSeed;
const metricFn=_metric==='maxiso'?findFloorMaxChamberArea:_metric==='maxghost'?countFloorGhostStairs
:_metric==='maxwalk'?calcFloorWalkCost:countFloorTiles;
const showDim=_metric==='maxiso'||_metric==='maxghost';
const rows=collectMetricPerFloor(searchEngine,metricFn,_metric!=='maxghost',_edgeSeed);
const results=rows.map(r=>{
const valHtml=_metric==='maxwalk'?fmtStep(r.val):r.val;
let at='';
if(_metric==='maxghost'){const gs=[];scanGhostStairs(searchEngine.di[r.f],gs);at=`<br>${ghostLineHtml(r.f,gs.join(', '))}`;}
const cardHtml=`${seedTagHtml(seed)}<br>`
+`<span style="color:#ffc90e;font-weight:bold;font-size:13px">${valHtml}</span> `
+`<span style="color:#9ab;font-size:11px">B${r.f+1}F</span>`
+(showDim?` <span style="color:#678;font-size:10px">${r.dim}</span>`:'')+at;
return{seed,rStr:'DD',html:cardHtml,jumpFloor:r.f,sortCost:r.val,fc:searchEngine.floorCount,_dimLabel:r.dim};
});
return results.length>0?results:null;
}
const boxHtml=ChestHtml(searchEngine,conds);
if(boxHtml===null)return null;
const elistResult=checkElistAndD(searchEngine,conds,params.searchOnlyWithD,job._onlyMonExpectedStr);
if(!elistResult.match)return null;
const anomResult=checkAnomalies(searchEngine,conds);
if(!anomResult.match)return null;
let jumpToFloor=matchJumpFloor(elistResult,anomResult);
let upToFloor=-1;
if(_fastMode!=='map'){
if((conds.elist||conds.onlyMon)&&elistResult.jumpToFloor!==-1){
upToFloor=elistResult.jumpToFloor;
}else if(_fastMode==='floor'&&conds.depth2){
const _d2=parseInt(conds.depth2);
if(searchEngine.floorCount<_d2)return null;
upToFloor=_d2;
if(jumpToFloor===-1)jumpToFloor=_d2-1;
}
}
const fastestRes=buildFastestMapHtml(searchEngine,!params.showFloors,upToFloor);
if(fastestRes===null)return null;
const html=buildSeedCardHtml({searchEngine,seed,rStr,targetRankKey,conds,boxHtml,specialHitDetails:elistResult.specialHitDetails,anomalyDetails:anomResult.anomalyDetails,mid:fastestRes.html});
return{seed,rStr,html,hasD:elistResult.hasMatchedD,jumpFloor:jumpToFloor,sortCost:fastestRes.cost,fc:searchEngine.floorCount};
}
};
function getProcessorEntry(name){
switch(name){
case'ultimate':return{setup:SEED_SETUP.ultimate,proc:SEED_PROCESSORS.ultimate};
case'multibug':return{setup:SEED_SETUP.multibug,proc:SEED_PROCESSORS.multibug};
case'fastest':return{setup:SEED_SETUP.fastest,proc:SEED_PROCESSORS.fastest};
case'item':return{setup:SEED_SETUP.item,proc:SEED_PROCESSORS.item};
}
return null;
}
async function coreRunScanJob(job,io){
const totalCombos=job.ranks.length*(job.endSeed-job.startSeed+1);
let processed=0,hitCount=0;
const searchEngine=new GrottoDetail();
const entry=getProcessorEntry(job.processor);
if(!entry)throw new Error('unknown processor: '+job.processor);
const proc=entry.proc;
if(entry.setup)entry.setup(searchEngine,job);
const yieldStride=searchYieldStride(job.processor!=='ultimate'
||needsMapGeneration(job.conds,job.params&&job.params.searchOnlyWithD));
const allRanks=job.allRanks||job.ranks;
const tagOrder=!!job.tagOrder;
let rankOrder;
const tag=(it,rank,seed,k)=>{
if(tagOrder){
if(!rankOrder){
rankOrder=new Map();
for(let i=0;i<allRanks.length;i++){
const value=allRanks[i];
if(i in allRanks&&value===value&&!rankOrder.has(value))rankOrder.set(value,i);
}
}
const order=rankOrder.get(rank);
it._ord=((order===undefined?-1:order)*0x10000+seed)*4096+k;
}
return it;
};
const runSeed=(rank,rStr,targetRankKey,seed,list)=>{
searchEngine.MapSeed=seed;
searchEngine.MapRank=rank;
const item=proc(searchEngine,seed,rStr,targetRankKey,job);
if(item){
hitCount++;
if(Array.isArray(item))item.forEach((it,k)=>list.push(tag(it,rank,seed,k)));
else list.push(tag(item,rank,seed,0));
}
processed++;
};
if(job.seedMajor||job.bySeed){
const rankInfo=rankInfoList(job.ranks);
const byRank=rankInfo.map(()=>[]),bySeed=!!job.bySeed;
const seedStride=Math.max(1,Math.round(yieldStride/rankInfo.length));
for(let seed=job.startSeed;seed<=job.endSeed;seed++){
if(io.cancelled())break;
if(seed%seedStride===0){
io.progress({processed,total:totalCombos,hits:hitCount,seedHex:hex4(seed)});
if(bySeed&&byRank[0].length>0){io.batch(byRank[0]);byRank[0]=[];}
await io.yield();
}
for(let ri=0;ri<rankInfo.length;ri++){
const{rank,rStr,targetRankKey}=rankInfo[ri];
runSeed(rank,rStr,targetRankKey,seed,byRank[bySeed?0:ri]);
}
}
for(const list of byRank)if(list.length>0)io.batch(list);
return hitCount;
}
let batch=[];
for(const rank of job.ranks){
if(io.cancelled())break;
const rStr=hex2(rank),targetRankKey=resolveRankKey(rStr,rank);
for(let seed=job.startSeed;seed<=job.endSeed;seed++){
if(io.cancelled())break;
if(seed%yieldStride===0){
io.progress({processed,total:totalCombos,hits:hitCount,rStr,seedHex:hex4(seed)});
if(batch.length>0){io.batch(batch);batch=[];}
await io.yield();
}
runSeed(rank,rStr,targetRankKey,seed,batch);
}
}
if(batch.length>0)io.batch(batch);
return hitCount;
}
async function coreRunATMonsterJob(job,io){
const conds=job.conds;
const{N,atmin,atmax,deftMax,pType,atThreshold,atMaxSteps,searchOnlyWithD,searchFilterLoc}=job;
const userDeft=job.userDeft==null?DEFAULT_USER_DEFT:job.userDeft;
const atMchSeeds=new Map();
for(let seed=job.startSeed;seed<=job.endSeed;seed++){
if((seed&8191)===0){if(io.cancelled())return 0;await io.yield();}
const pair=getATPair(seed,N);
if(pair.atN<atmin||pair.atN>atmax)continue;
if(deftMax>=0&&calcDeftness(pair.atN1)>deftMax)continue;
atMchSeeds.set(seed,pair);
}
const atPtnOffsets=new Map();
if(pType>0){
let scanned=0;
for(const[seed,pair]of atMchSeeds){
if((++scanned&255)===0){if(io.cancelled())return 0;await io.yield();}
const frame=battleATContext(N,calcDeftness(pair.atN1),userDeft);
const{foundOffsets}=scanSeedForAtPattern(seed,atMaxSteps,atThreshold,pType,frame.firstUnused[0]);
if(foundOffsets.length>0)atPtnOffsets.set(seed,foundOffsets);
else atMchSeeds.delete(seed);
}
}
const yieldStride=searchYieldStride(needsMapGeneration(conds,searchOnlyWithD));
const searchEngine=new GrottoDetail();
SEED_SETUP.ultimate(searchEngine,job);
const rankInfo=rankInfoList(job.ranks);
const totalCombos=atMchSeeds.size*rankInfo.length;
let processed=0,hitCount=0,batch=[],tailSeed=-1,tail='';
seeds:for(const[seed,atinfo]of atMchSeeds)for(const{rank,rStr,targetRankKey}of rankInfo){
if(io.cancelled())break seeds;
if(processed%yieldStride===0){
io.progress({processed,total:totalCombos,hits:hitCount});
if(batch.length>0){io.batch(batch);batch=[];}
await io.yield();
}
processed++;
searchEngine.MapSeed=seed;
searchEngine.MapRank=rank;
const match=evaluateMapSearchConditions(searchEngine,seed,targetRankKey,conds,searchFilterLoc,searchOnlyWithD,job._onlyMonExpectedStr);
if(!match)continue;
const{boxHtml,elistResult,anomResult}=match;
hitCount++;
if(tailSeed!==seed){
tailSeed=seed;
const offsets=atPtnOffsets.get(seed);
let diffsHtml='',patHtml='';
if(offsets){
patHtml=buildAtPatternBoxHtml(job.patternName,job.probText,buildAtOffsetsHtml(offsets));
diffsHtml=buildBattleAtDiffsHtml(offsets,N,calcDeftness(atinfo.atN1),userDeft);
}
tail=buildAtInfoCardHtml(seed,N,atinfo.atN,atinfo.atN1,diffsHtml)+patHtml;
}
const html=buildSeedCardHtml({searchEngine,seed,rStr,targetRankKey,conds,boxHtml,specialHitDetails:elistResult.specialHitDetails,anomalyDetails:anomResult.anomalyDetails,tail});
batch.push({seed,rStr,html,hasD:elistResult.hasMatchedD,jumpFloor:matchJumpFloor(elistResult,anomResult),pop:atinfo.atN});
}
if(batch.length>0)io.batch(batch);
return hitCount;
}
async function coreRunATPatternJob(job,io){
const totalSeeds=job.endSeed-job.startSeed+1,N=job.POPIndex;
const userDeft=job.userDeft==null?DEFAULT_USER_DEFT:job.userDeft;
let hitCount=0,processed=0,batch=[];
for(let seed=job.startSeed;seed<=job.endSeed;seed++){
if(io.cancelled())break;
if(job.searchFilterLoc&&calcLocations(seed,job.targetRankKey).outputOrder.length===0){processed++;continue;}
if(processed%1000===0){
io.progress({processed,total:totalSeeds,hits:hitCount,seedHex:hex4(seed)});
if(batch.length>0){io.batch(batch);batch=[];}
await io.yield();
}
processed++;
const{atN,atN1}=getATPair(seed,N),deft=calcDeftness(atN1);
const{foundOffsets}=scanSeedForAtPattern(seed,job.maxSteps,job.threshold,job.pType,battleATContext(N,deft,userDeft).firstUnused[0]);
if(foundOffsets.length===0)continue;
hitCount++;
const html=`${seedTagHtml(seed,13)}<br>
${buildAtPatternBoxHtml(job.patternName,job.probText,buildAtOffsetsHtml(foundOffsets))}
${buildAtInfoCardHtml(seed,N,atN,atN1,buildBattleAtDiffsHtml(foundOffsets,N,deft,userDeft))}
`;
batch.push({seed,rStr:null,html,pop:atN});
}
if(batch.length>0)io.batch(batch);
return hitCount;
}
function getCoreSearchRunner(kind){
if(kind==='scan')return coreRunScanJob;
if(kind==='atMonster')return coreRunATMonsterJob;
if(kind==='atPattern')return coreRunATPatternJob;
return()=>0;
}
const SKILL_DB=[
{id:9,cat:"skill",weapon:"Minstrel",jp:"火ふき芸",en:"Hot Lick",target:"S",at:[128,0],miss:120,ev:0,blk:0,el:5,metal:0,dmg:{s:3,b:20}},
{id:10,cat:"skill",weapon:"Hammer",jp:"ビッグバン",en:"Big Banga",target:"A",at:[74,0],miss:74,ev:0,blk:1,el:10,metal:0,dmg:{s:60,b:300},hiden:1},
{id:11,cat:"spell",jp:"ドルマドン",en:"Kazammle",target:"S",at:[67,0],miss:59,ev:0,blk:1,el:10,metal:0,cls:[10],dmg:{s:30,b:285,m:615,st:"might",lo:480,hi:999}},
{id:12,cat:"spell",jp:"メラガイアー",en:"Kafrizzle",target:"S",at:[55,0],miss:41,ev:0,blk:1,el:5,metal:0,cls:[2],dmg:{s:23,b:292,m:600,st:"might",lo:480,hi:999}},
{id:33,cat:"spell",jp:"バギムーチョ",en:"Kaswooshle",target:"G",at:[46,1],ev:0,blk:0,el:7,metal:0,cls:[11],dmg:{s:50,b:200,m:500,st:"might",lo:550,hi:999}},
{id:26,cat:"skill",weapon:"Boomerang",jp:"ギガスロー",en:"Gigathrow",target:"S",at:[39,0],miss:29,ev:1,blk:1,el:8,metal:0,hiden:1},
{id:24,cat:"skill",weapon:"Whip",jp:"双竜打ち (単体)",en:"Twin Dragon Lash (Single)",target:"S",at:[30,12],ev:1,blk:1,el:0,metal:0,hitRange:{normalMin:2,max:2},mul:1.25,aimGroup:n=>n===1},
{id:31,cat:"spell",jp:"マヒャド",en:"Kacrack",target:"A",at:[29,1],ev:0,blk:1,el:6,metal:0,cls:[2],dmg:{s:12,b:92,m:216,st:"might",lo:200,hi:999}},
{id:25,cat:"skill",weapon:"Whip",jp:"地這い大蛇",en:"Serpent's Bite",target:"G",at:[29,1],ev:1,blk:1,el:9,metal:0,hiden:1,mul:2},
{id:27,cat:"skill",weapon:"Hammer",jp:"ランドインパクト",en:"Crackerwhack",target:"A",at:[29,1],ev:0,blk:1,el:9,metal:0,dmg:{s:15,b:175}},
{id:28,cat:"skill",weapon:"Bow",jp:"シャイニングボウ",en:"Shining Shot",target:"A",at:[29,1],ev:0,blk:1,el:11,metal:0,dmg:{s:5,b:150},hiden:1},
{id:42,cat:"skill",weapon:"Boomerang",jp:"シャインスコール",en:"Starburst Throw",target:"A",at:[29,1],ev:0,blk:1,el:11,metal:0,dmg:{s:10,b:105}},
{id:43,cat:"spell",jp:"イオグランデ",en:"Kaboomle",target:"A",at:[29,1],ev:0,blk:0,el:8,metal:0,cls:[10],dmg:{s:10,b:210,m:480,st:"might",lo:550,hi:999}},
{id:44,cat:"item",jp:"ばくだん石",en:"Rockbomb shard",target:"A",at:[29,1],ev:0,blk:0,el:0,metal:0,dmg:{s:5,b:25}},
{id:40,cat:"item",jp:"マグマの杖",en:"Magma Staff",target:"A",at:[28,1],miss:20,ev:0,blk:0,el:8,metal:0,dmg:{s:5,b:25}},
{id:21,cat:"skill",weapon:"Sword",jp:"ギガブレイク",en:"Gigagash",target:"G",at:[23,1],miss:0,ev:0,blk:1,el:11,metal:0,dmg:{s:75,b:260,m:520,st:"str+might",lo:500,hi:1998},hiden:1},
{id:23,cat:"skill",weapon:"Whip",jp:"らせん打ち",en:"Hypnowhip",target:"S",at:[22,0],miss:14,ev:1,blk:1,el:0,metal:0},
{id:22,cat:"skill",weapon:"Spear",jp:"ジゴスパーク",en:"Lightning Storm",target:"A",at:[20,1],ev:0,blk:1,antiBlk:false,el:8,metal:0,dmg:{s:15,b:205,m:405,st:"str+might",lo:500,hi:1998},hiden:1},
{id:45,cat:"skill",weapon:"Fisticuffs",jp:"ばくれつけん",en:"Multifists",target:"RA",at:[20,8],ev:1,blk:1,el:0,metal:0,hitRange:{normalMin:4,max:4},mul:0.5},
{id:46,cat:"skill",weapon:"Fisticuffs",jp:"岩石おとし",en:"Boulder Toss",target:"A",at:[20,1],ev:1,blk:1,el:9,metal:0,dmg:{s:10,b:110,m:300,st:"str+deft",lo:500,hi:1998}},
{id:30,cat:"spell",jp:"マヒャデドス",en:"Kacrackle",target:"A",at:[17,1],ev:0,blk:0,el:6,metal:0,cls:[2],dmg:{s:20,b:185,m:510,st:"might",lo:550,hi:999}},
{id:47,cat:"spell",jp:"バギクロス",en:"Kaswoosh",target:"G",at:[17,1],ev:0,blk:0,el:7,metal:0,cls:[5,11],dmg:{s:50,b:130,m:205,st:"might",lo:200,hi:999}},
{id:48,cat:"skill",weapon:"Spear",jp:"一閃づき",en:"Thunder Thrust",target:"S",at:[14,0],miss:0,ev:1,blk:1,el:0,metal:0},
{id:35,cat:"skill",weapon:"Whip",jp:"愛のムチ",en:"Lashings of Love",target:"G",at:[14,5],ev:1,blk:1,el:0,metal:0,tmul:{12:1.5}},
{id:36,cat:"skill",weapon:"Claws",jp:"ゴッドスマッシュ",en:"Hand of God",target:"S",at:[14,0],ev:0,blk:1,el:11,metal:0,dmg:{s:40,b:220,m:440,st:"str",lo:300,hi:999},hiden:1},
{id:37,cat:"skill",weapon:"Fan",jp:"波紋演舞",en:"Water Slaughterer",target:"S",at:[14,0],ev:1,blk:1,el:0,metal:0,tmul:{10:1.5}},
{id:49,cat:"skill",weapon:"Axe",jp:"たいぼく斬",en:"Poplar Toppler",target:"S",at:[14,0],ev:1,blk:1,el:0,metal:0,tmul:{4:1.5}},
{id:50,cat:"skill",weapon:"Axe",jp:"蒼天魔斬",en:"Parallax",target:"S",at:[14,0],ev:1,blk:1,el:0,metal:0,mul:1.25},
{id:38,cat:"skill",weapon:"Axe",jp:"オノむそう",en:"Axes of Evil",target:"G",at:[14,4],ev:1,blk:1,el:0,metal:0},
{id:15,cat:"skill",weapon:"Axe",jp:"森羅万象斬",en:"Whopper Chop",target:"S",at:[14,0],ev:0,blk:1,el:0,metal:0,dmg:{s:20,b:200,m:480,st:"str",lo:250,hi:600},hiden:1},
{id:51,cat:"skill",weapon:"Bow",jp:"さみだれうち",en:"Rain of Pain",target:"RA",at:[14,10],ev:1,blk:1,el:0,metal:0,hitRange:{normalMin:4,max:4},mul:0.5},
{id:52,cat:"skill",weapon:"Fisticuffs",jp:"せいけんづき",en:"Knuckle Sandwich",target:"S",at:[14,0],ev:1,blk:1,el:0,metal:0},
{id:4,cat:"skill",weapon:"Gladiator",jp:"とうこん討ち",en:"Clap Trap",target:"S",at:[14,1],ev:1,blk:1,el:0,metal:0,fh:2,mul:1.2},
{id:5,cat:"skill",weapon:"Gladiator",jp:"とうこん討ち(毒針)",baseSkillId:4,en:"Clap Trap (Poison Needle)",target:"S",at:[14,0],ev:1,blk:1,el:0,metal:0,equip:"どくばり"},
{id:29,cat:"skill",weapon:"Paladin",jp:"グランドネビュラ",en:"Solar Flair",target:"G",at:[14,1],ev:0,blk:1,el:11,metal:0,dmg:{s:15,b:195,m:390,st:"mending",lo:200,hi:849},hiden:1},
{id:53,cat:"spell",jp:"ドルモーア",en:"Kazam",target:"S",at:[14,0],ev:0,blk:0,el:10,metal:0,cls:[10],dmg:{s:30,b:150,m:345,st:"might",lo:225,hi:999}},
{id:54,cat:"spell",jp:"バギマ",en:"Swoosh",target:"G",at:[14,1],ev:0,blk:0,el:7,metal:0,cls:[5,11],dmg:{s:15,b:40,m:138,st:"might",lo:100,hi:999}},
{id:13,cat:"spell",jp:"メラゾーマ",en:"Kafrizz",target:"S",at:[11,0],ev:0,blk:1,el:5,metal:0,cls:[2],dmg:{s:12,b:190,m:319,st:"might",lo:220,hi:999}},
{id:55,cat:"spell",jp:"バギ",en:"Woosh",target:"G",at:[11,1],ev:0,blk:0,el:7,metal:0,cls:[5,11],dmg:{s:8,b:16,m:69,st:"might",lo:50,hi:999}},
{id:16,cat:"item",jp:"さばきの杖",en:"Staff of Sentencing",target:"G",at:[11,1],ev:0,blk:0,el:7,metal:0,dmg:{s:8,b:16}},
{id:56,cat:"item",jp:"れっぷうのおうぎ",en:"Foehn Fan",target:"G",at:[11,1],ev:0,blk:0,el:7,metal:0,dmg:{s:8,b:16}},
{id:1,cat:"skill",weapon:"Other",jp:"攻撃",en:"Attack",target:"S",at:[8,8],miss:0,ev:1,blk:1,el:0,metal:0,fh:2},
{id:3,cat:"skill",weapon:"Other",jp:"攻撃(毒針)",baseSkillId:1,en:"Attack (Poison Needle)",target:"S",at:[8,0],miss:0,ev:1,blk:1,el:0,metal:0,equip:"どくばり"},
{id:57,cat:"skill",weapon:"Whip",jp:"攻撃(ｸﾞﾙｰﾌﾟ)",en:"Attack(Group)",target:"G",at:[8,4],miss:0,ev:1,blk:1,el:0,metal:0},
{id:2,cat:"skill",weapon:"Boomerang",jp:"攻撃(全体)",en:"Attack(All)",target:"A",at:[8,4],miss:0,ev:1,blk:1,el:0,metal:0},
{id:58,cat:"skill",weapon:"Sword",jp:"ドラゴン斬り",en:"Dragon Slash",target:"S",at:[8,1],ev:1,blk:1,el:0,metal:0,fh:2,tmul:{1:1.5}},
{id:7,cat:"skill",weapon:"Sword",jp:"メタル斬り",en:"Metal Slash",target:"S",at:[8,1],ev:1,blk:1,el:0,metal:1,fh:2},
{id:6,cat:"skill",weapon:"Sword",jp:"はやぶさ斬り",en:"Falcon Slash",target:"S",at:[8,8],ev:1,blk:1,el:0,metal:0,hit:2,fh:4,mul:0.75},
{id:59,cat:"skill",weapon:"Sword",jp:"ギガスラッシュ",en:"Gigaslash",target:"G",at:[8,4],ev:0,blk:1,el:11,metal:0,dmg:{s:20,b:160,m:360,st:"str+might",lo:500,hi:1998}},
{id:8,cat:"skill",weapon:"Spear",jp:"しっぷうづき",en:"Mercurial Thrust",target:"S",at:[8,0],pri:2,ev:1,blk:1,el:0,metal:0},
{id:60,cat:"skill",weapon:"Spear",jp:"けものづき",en:"Cattle Prod",target:"S",at:[8,0],ev:1,blk:1,el:0,metal:0,tmul:{2:1.5}},
{id:61,cat:"skill",weapon:"Knife",jp:"キラーブーン",en:"Fly Swat",target:"S",at:[8,1],ev:1,blk:1,el:0,metal:0,kph:2,tmul:{5:1.5}},
{id:62,cat:"skill",weapon:"Wand",jp:"悪魔ばらい",en:"Beelzefreeze",target:"S",at:[8,0],ev:1,blk:1,el:0,metal:0},
{id:63,cat:"skill",weapon:"Staff",jp:"黄泉送り",en:"Deliverance",target:"S",at:[8,0],ev:1,blk:1,el:0,metal:0,tmul:{7:1.5}},
{id:64,cat:"skill",weapon:"Claws",jp:"ウィングブロウ",en:"Propeller Blade",target:"S",at:[8,8],ev:1,blk:1,el:7,metal:0,hit:2},
{id:65,cat:"skill",weapon:"Claws",jp:"裂鋼拳",en:"Can Opener",target:"S",at:[8,0],ev:1,blk:1,el:0,metal:0,tmul:{6:1.5}},
{id:66,cat:"skill",weapon:"Claws",jp:"タイガークロー",en:"Hardclaw",target:"S",at:[8,8],ev:1,blk:1,el:0,metal:0,hit:2,mul:0.75},
{id:67,cat:"skill",weapon:"Hammer",jp:"ドラムクラッシュ",en:"Monster Masher",target:"S",at:[8,0],ev:1,blk:1,el:0,metal:0,tmul:{11:1.5}},
{id:68,cat:"skill",weapon:"Bow",jp:"バードシュート",en:"Flutter Disaster",target:"S",at:[8,0],ev:1,blk:1,el:0,metal:0,tmul:{3:1.5}},
{id:69,cat:"skill",weapon:"Boomerang",jp:"クロスカッター",en:"Crosscutter Throw",target:"A",at:[8,4],ev:1,blk:1,el:0,metal:0,mul:0.75},
{id:39,cat:"skill",weapon:"Boomerang",jp:"パワフルスロー",en:"Power Throw",target:"A",at:[8,5],ev:1,blk:1,el:0,metal:0,mul:0.75},
{id:70,cat:"skill",weapon:"Boomerang",jp:"スライムブロウ",en:"Ooze Bruiser",target:"A",at:[8,5],ev:1,blk:1,el:0,metal:0,tmul:{0:1.5}},
{id:71,cat:"skill",weapon:"Boomerang",jp:"バーニングバード",en:"Firebird Throw",target:"RA",at:[8,8],ev:1,blk:1,el:5,metal:0,hitRange:{normalMin:7,max:7},mul:0.3},
{id:72,cat:"skill",weapon:"Boomerang",jp:"メタルウィング",en:"Metalicker",target:"A",at:[8,5],ev:1,blk:1,el:0,metal:1},
{id:73,cat:"skill",weapon:"Fisticuffs",jp:"石つぶて",en:"Stone's Throw",target:"G",at:[8,8],ev:1,blk:1,el:9,metal:0,dmg:{s:7,b:17}},
{id:74,cat:"skill",weapon:"Fisticuffs",jp:"かまいたち",en:"Wind Sickles",target:"G",at:[8,5],ev:1,blk:1,el:0,metal:0},
{id:75,cat:"skill",weapon:"Gladiator",jp:"もろば斬り",en:"Double-Edged Slash",target:"S",at:[8,0],miss:0,ev:1,blk:1,el:0,metal:0,mul:1.5},
{id:34,cat:"skill",weapon:"Gladiator",jp:"無心こうげき",en:"Blind Man's Biff",target:"RS",at:[8,1],ev:1,blk:1,el:0,metal:0,fh:2,mul:1.5},
{id:41,cat:"skill",weapon:"Luminary",jp:"バックダンサー呼び",en:"Disco Stew",target:"A",at:[8,1],ev:1,blk:1,el:0,metal:0,dmg:{s:25,b:210}},
{id:14,cat:"spell",jp:"メラ",en:"Frizz",target:"S",at:[8,0],ev:0,blk:1,el:5,metal:0,cls:[2],dmg:{s:2,b:14,m:99,st:"might",lo:50,hi:999}},
{id:76,cat:"spell",jp:"メラミ",en:"Frizzle",target:"S",at:[8,0],ev:0,blk:1,el:5,metal:0,cls:[2],dmg:{s:10,b:80,m:199,st:"might",lo:100,hi:999}},
{id:77,cat:"spell",jp:"ヒャド",en:"Crack",target:"S",at:[8,0],ev:0,blk:1,el:6,metal:0,cls:[2,5],dmg:{s:5,b:30,m:119,st:"might",lo:50,hi:999}},
{id:32,cat:"spell",jp:"ヒャダルコ",en:"Crackle",target:"G",at:[8,8],ev:0,blk:1,el:6,metal:0,cls:[2,5],dmg:{s:8,b:50,m:150,st:"might",lo:100,hi:999}},
{id:78,cat:"spell",jp:"ドルマ",en:"Zam",target:"S",at:[8,0],ev:0,blk:0,el:10,metal:0,cls:[10],dmg:{s:8,b:24,m:139,st:"might",lo:62,hi:999}},
{id:79,cat:"spell",jp:"ドルクマ",en:"Zammle",target:"S",at:[8,0],ev:0,blk:0,el:10,metal:0,cls:[10],dmg:{s:15,b:65,m:228,st:"might",lo:125,hi:999}},
{id:80,cat:"item",jp:"はじゃのつるぎ",en:"Cautery Sword",target:"A",at:[8,1],ev:1,blk:0,el:5,metal:0,dmg:{s:2,b:8}},
{id:81,cat:"item",jp:"ひかりのつるぎ",en:"Aurora Blade",target:"A",at:[8,1],ev:1,blk:0,el:5,metal:0,dmg:{s:2,b:8}},
{id:82,cat:"item",jp:"ほのおのつるぎ",en:"Fire Blade",target:"A",at:[8,1],ev:1,blk:0,el:5,metal:0,dmg:{s:5,b:28}},
{id:83,cat:"item",jp:"インフェルノソード",en:"Inferno Blade",target:"A",at:[8,1],ev:1,blk:0,el:5,metal:0,dmg:{s:5,b:28}},
{id:84,cat:"item",jp:"こおりのやいば",en:"Icicle Dirk",target:"G",at:[8,8],ev:0,blk:0,el:6,metal:0,dmg:{s:5,b:30}},
{id:85,cat:"item",jp:"フェンリルのキバ",en:"Fenrir Fang",target:"G",at:[8,8],ev:0,blk:0,el:6,metal:0,dmg:{s:5,b:30}},
{id:86,cat:"item",jp:"まどうしの杖",en:"Wizard's Staff",target:"S",at:[8,0],ev:0,blk:1,el:5,metal:0,dmg:{s:2,b:14}},
{id:87,cat:"item",jp:"ドラゴンの杖",en:"Wyrmwand",target:"A",at:[8,1],ev:1,blk:0,el:5,metal:0,dmg:{s:5,b:28}},
{id:88,cat:"item",jp:"ほのおのツメ",en:"Fire Claws",target:"A",at:[8,1],ev:1,blk:0,el:5,metal:0,dmg:{s:5,b:28}},
{id:89,cat:"item",jp:"しゃくねつのツメ",en:"Combusticlaws",target:"A",at:[8,1],ev:1,blk:0,el:5,metal:0,dmg:{s:5,b:28}},
{id:17,cat:"skill",weapon:"Staff",jp:"なぎはらい",en:"Party Pooper",target:"G",at:[6,6],ev:1,blk:1,el:0,metal:0},
{id:19,cat:"skill",weapon:"Ranger",jp:"みのがす",en:"Mercy",target:"A",at:[0,0],miss:0,ev:0,blk:0,el:12,metal:0},
{id:18,cat:"spell",jp:"ザラキーマ",en:"Kathwack",target:"A",at:[0,0],ev:0,blk:0,el:12,metal:0,cls:[1]},
{id:90,cat:"skill",weapon:"Armamentalist",jp:"ファイアフォース",en:"Fire Fource",target:"P",at:[0,0],ev:0,blk:0,el:0,metal:0,addsEl:[5]},
{id:91,cat:"skill",weapon:"Armamentalist",jp:"アイスフォース",en:"Frost Fource",target:"P",at:[0,0],ev:0,blk:0,el:0,metal:0,addsEl:[6]},
{id:92,cat:"skill",weapon:"Armamentalist",jp:"ストームフォース",en:"Gale Fource",target:"P",at:[0,0],ev:0,blk:0,el:0,metal:0,addsEl:[7,8]},
{id:93,cat:"skill",weapon:"Armamentalist",jp:"ダークフォース",en:"Funereal Fource",target:"P",at:[0,0],ev:0,blk:0,el:0,metal:0,addsEl:[9,10]},
{id:94,cat:"skill",weapon:"Armamentalist",jp:"ライトフォース",en:"Life Fource",target:"P",at:[0,0],ev:0,blk:0,el:0,metal:0,addsEl:[11]},
{id:20,cat:"skill",weapon:"Other",jp:"おうえん",en:"Egg On",target:"O",at:[0,0],miss:0,ev:0,blk:0,el:0,metal:0,hiden:1},
{id:95,cat:"skill",weapon:"Other",jp:"ためる",en:"Psyche Up",target:"U",at:[0,0],miss:0,ev:0,blk:0,el:0,metal:0}
];
const GROTTO_BATTLE={
1:{
1:{x:3,m:[["00B",1,3,0,4,10,2,10],["00E",1,3,0,4,12,2,12],["022",1,3,0,4,10,2,10],["082",1,2,0,4,11,1,11],["08C",1,3,0,4,11,2,11]]},
2:{x:3,m:[["036",1,3,0,4,11,2,11],["03B",1,3,0,4,11,2,11],["063",1,2,0,4,10,2,10],["087",1,2,0,4,11,2,11],["0BD",1,1,0,4,11,1,11]]},
3:{x:4,m:[["034",1,3,0,4,10,1,10],["083",1,3,0,4,12,2,12],["08B",1,2,0,4,11,2,11],["099",1,2,0,4,11,2,11],["101",1,2,0,4,11,2,11]]},
4:{x:4,m:[["076",1,3,0,4,11,2,11],["07C",1,3,0,4,11,2,11],["080",1,2,0,4,12,2,12],["0AE",1,1,0,4,12,2,12],["0D9",1,2,0,4,11,1,11]]},
5:{x:4,m:[["052",1,2,0,4,11,1,11],["07D",1,3,0,4,11,2,11],["0B6",1,2,0,4,12,2,12],["0C5",1,2,0,4,12,2,12],["0DD",1,1,0,4,11,1,11]]},
6:{x:4,m:[["02F",1,3,0,4,11,2,11],["089",1,2,0,4,11,1,11],["097",1,3,0,4,12,2,12],["0A9",1,1,0,4,12,2,12],["105",1,2,0,4,12,2,12]]},
7:{x:4,m:[["04D",1,1,0,4,10,0,1],["089",1,2,0,4,12,2,12],["0B4",1,2,0,4,12,2,12],["0B7",1,1,0,4,12,2,12],["0D5",1,2,0,4,11,1,11]]},
8:{x:3,m:[["037",1,3,0,4,6,2,6],["0C6",1,2,0,4,12,2,12],["0F5",1,1,0,4,11,2,11],["102",1,1,0,4,12,2,12],["109",1,1,0,4,12,2,12]]},
9:{x:3,m:[["035",1,2,0,4,11,2,11],["0AF",1,1,0,4,11,1,11],["0ED",1,1,0,4,11,1,11],["109",1,1,0,4,11,1,11],["14E",1,1,0,4,11,1,11]]},
10:{x:3,m:[["0B5",1,2,0,4,11,1,11],["0ED",1,2,0,4,11,1,11],["0F1",1,1,0,4,11,1,11],["147",1,1,1,0,1,0,1],["14E",1,1,0,4,11,1,11]]},
11:{x:3,m:[["035",1,2,0,4,11,2,11],["0D7",1,1,0,4,12,1,12],["0E2",1,1,0,4,11,1,11],["0ED",1,2,0,4,11,1,11],["147",1,1,1,0,1,0,1]]},
12:{x:3,m:[["0D7",1,1,0,4,11,1,11],["0E2",1,1,0,4,12,1,12],["0EB",1,1,0,4,11,1,11],["0F1",1,1,0,4,11,1,11],["149",1,1,0,4,12,1,12]]},
},
2:{
1:{x:3,m:[["053",1,3,0,4,10,2,10],["077",1,2,1,0,1,0,1],["084",1,3,0,4,10,2,10],["096",1,2,0,4,11,1,11],["0BA",1,2,0,4,11,2,11]]},
2:{x:3,m:[["02A",1,3,0,4,12,2,12],["09F",1,2,0,4,11,2,11],["0A4",1,1,0,4,10,2,10],["0C8",1,3,0,4,11,2,11],["0DC",1,1,1,4,11,1,11]]},
3:{x:4,m:[["040",1,4,1,0,1,0,1],["04C",1,2,0,4,12,2,12],["0A3",1,2,0,4,11,1,11],["0B1",1,2,0,4,12,2,12]]},
4:{x:4,m:[["034",1,3,0,4,11,2,11],["062",1,3,0,4,11,2,11],["086",1,3,0,4,11,2,11],["08F",1,3,0,4,12,2,12],["0AC",1,1,0,4,11,1,11]]},
5:{x:4,m:[["062",1,3,0,4,11,2,11],["094",1,2,0,4,12,2,12],["0B2",1,2,0,4,11,1,11],["0CB",1,2,0,4,12,2,12],["0DD",1,1,0,4,11,1,11]]},
6:{x:4,m:[["097",1,3,0,4,12,2,12],["0A6",1,1,0,4,12,2,12],["0BC",1,2,0,4,12,2,12],["0D5",1,2,0,4,11,1,11],["105",1,2,0,4,12,2,12]]},
7:{x:4,m:[["01B",1,3,0,4,12,2,12],["0B8",1,1,0,4,12,2,12],["0DE",1,1,0,4,12,2,12],["105",1,2,0,4,12,2,12],["141",1,1,0,4,11,1,11]]},
8:{x:3,m:[["035",1,2,0,4,11,2,11],["04D",1,2,0,4,12,2,12],["0A8",1,2,0,4,12,2,12],["0B8",1,2,0,4,12,2,12],["141",1,2,0,4,12,2,12]]},
9:{x:3,m:[["035",1,2,0,4,11,2,11],["0B8",1,2,0,4,11,1,11],["0C2",1,2,0,4,11,1,11],["0EF",1,2,0,4,11,1,11],["141",1,3,0,4,11,1,11]]},
10:{x:3,m:[["04D",1,2,0,4,11,1,11],["0C2",1,2,0,4,11,1,11],["0EF",1,2,0,4,11,1,11],["0FE",1,2,0,4,11,1,11],["14A",1,1,0,4,12,1,12]]},
11:{x:3,m:[["0B9",1,1,0,4,12,1,12],["0E6",1,1,1,0,1,0,1],["0EF",1,2,0,4,11,1,11],["0FE",1,2,0,4,11,1,11],["14A",1,1,0,4,12,1,12]]},
12:{x:3,m:[["0E4",1,1,1,0,1,0,1],["0E5",1,1,1,0,1,0,1],["0E6",1,1,1,0,1,0,1],["0F2",1,1,0,4,12,1,12],["14A",1,1,0,4,11,1,11]]},
},
3:{
1:{x:3,m:[["008",1,3,0,4,10,2,10],["067",1,3,0,4,10,2,10],["06A",1,2,0,4,11,1,11],["06D",1,3,0,4,11,2,11]]},
2:{x:3,m:[["012",1,3,0,4,11,2,11],["05F",1,3,0,4,12,2,12],["065",1,2,0,4,11,2,11],["072",1,3,0,4,11,2,11],["0CA",1,2,0,4,11,1,11]]},
3:{x:4,m:[["068",1,3,0,4,11,2,11],["06D",1,3,0,4,10,2,10],["0A5",1,1,0,4,11,1,11],["0E8",1,4,0,4,11,2,11],["0E9",1,2,0,4,11,2,11]]},
4:{x:4,m:[["056",1,2,0,4,12,2,12],["079",1,3,1,0,1,0,1],["0A2",1,2,0,4,12,2,12],["0A5",1,1,0,4,12,2,12],["0D9",1,1,0,4,10,1,10]]},
5:{x:4,m:[["031",1,3,0,4,10,2,10],["0BE",1,1,0,4,12,2,12],["0CC",1,2,0,4,11,1,11],["0D9",1,1,0,4,12,2,12],["103",1,2,0,4,12,2,12]]},
6:{x:4,m:[["0B2",1,2,0,4,12,2,12],["0B7",1,1,0,4,12,2,12],["0C1",1,2,0,4,12,2,12],["0CC",1,3,0,4,12,2,12],["103",1,2,0,4,12,2,12]]},
7:{x:4,m:[["02F",1,3,0,4,11,2,11],["0B7",1,1,0,4,12,2,12],["0C1",1,2,0,4,12,2,12],["0CE",1,2,0,4,12,2,12],["0DE",1,3,0,4,12,2,12]]},
8:{x:3,m:[["05D",1,3,0,4,11,2,11],["0C4",1,2,0,4,12,2,12],["0E0",1,1,0,4,12,2,12],["0F3",1,2,0,4,12,2,12],["143",1,2,0,4,12,2,12]]},
9:{x:3,m:[["0B8",1,2,0,4,11,1,11],["0E0",1,2,0,4,11,1,11],["0F7",1,2,0,4,11,1,11],["0FA",1,2,0,4,11,1,11],["143",1,2,0,4,11,1,11]]},
10:{x:3,m:[["0B9",1,1,0,4,11,1,11],["0F6",1,2,0,4,11,1,11],["0F7",1,2,0,4,11,1,11],["0FA",1,2,0,4,11,1,11]]},
11:{x:3,m:[["0EC",1,1,0,4,12,1,12],["0F6",1,2,0,4,11,1,11],["0FA",1,2,0,4,11,1,11],["145",1,1,0,4,11,1,11]]},
12:{x:3,m:[["0EC",1,2,0,4,12,1,12],["0F4",1,1,0,4,11,1,11],["0F8",1,2,0,4,9,1,9],["145",1,1,0,4,12,1,12]]},
},
4:{
1:{x:3,m:[["03D",1,3,0,4,13,2,13],["05E",1,3,0,4,10,2,10],["09D",1,3,0,4,11,2,11],["0CF",1,2,0,4,12,2,12],["104",1,2,0,4,12,1,12]]},
2:{x:3,m:[["051",1,2,0,4,11,2,11],["095",1,2,0,4,13,2,13],["09E",1,3,0,4,13,2,13],["0B3",1,2,0,4,11,2,11],["0D4",1,2,0,4,10,1,10]]},
3:{x:4,m:[["059",1,2,0,4,13,2,13],["06E",1,3,0,4,12,2,12],["0A2",1,3,0,4,13,2,13],["0CD",1,2,0,4,9,1,9],["104",1,2,0,4,10,2,10]]},
4:{x:4,m:[["013",1,3,0,4,11,2,11],["05A",1,2,0,4,12,2,12],["0A0",1,3,0,4,13,2,13],["0FF",1,2,0,4,12,2,12],["106",1,1,0,4,12,1,12]]},
5:{x:4,m:[["057",1,3,0,4,12,2,12],["060",1,3,0,4,12,2,12],["070",1,2,0,4,13,2,13],["0B4",1,3,0,4,13,2,13],["107",1,1,0,4,11,1,11]]},
6:{x:4,m:[["057",1,2,0,4,12,2,12],["0A8",1,1,0,4,12,2,12],["0A9",1,1,0,4,11,2,11],["0B4",1,2,0,4,13,2,13],["102",1,2,0,4,12,1,12]]},
7:{x:4,m:[["037",1,3,0,4,6,2,6],["0A8",1,1,0,4,12,1,12],["0AF",1,1,0,4,12,2,12],["0DA",1,1,0,4,13,2,13],["102",1,1,0,4,12,2,12]]},
8:{x:3,m:[["0B5",1,2,0,4,13,2,13],["0DA",1,1,0,4,12,2,12],["0F3",1,2,0,4,13,2,13],["0F5",1,1,0,4,12,2,12],["14B",1,1,0,4,12,2,12]]},
9:{x:3,m:[["0F0",1,2,0,4,11,1,11],["0F3",1,2,0,4,11,1,11],["0F5",1,1,0,4,12,1,12],["0F8",1,2,0,4,9,1,9],["14B",1,1,0,4,12,1,12]]},
10:{x:3,m:[["0F0",1,2,0,4,12,1,12],["0F8",1,2,0,4,9,1,9],["0FB",2,3,0,4,10,1,10],["10C",1,1,0,4,12,1,12],["14B",1,1,0,4,11,1,11]]},
11:{x:3,m:[["0B0",1,1,0,4,12,1,12],["0F8",1,2,0,4,9,1,9],["0FB",2,3,0,4,12,1,12],["0FD",1,2,0,4,11,1,11],["10C",1,1,0,4,12,1,12]]},
12:{x:3,m:[["0B0",1,1,0,4,12,1,12],["0FD",1,2,0,4,12,1,12],["108",1,1,0,4,12,1,12],["10C",1,1,0,4,11,1,11],["148",1,1,1,0,1,0,1]]},
},
5:{
1:{x:3,m:[["03E",1,3,0,4,10,1,10],["074",1,3,0,4,12,2,12],["07B",1,3,0,4,11,2,11],["07F",1,3,0,4,12,2,12],["0C8",1,1,0,4,11,2,11]]},
2:{x:3,m:[["086",1,3,0,4,11,1,11],["087",1,2,0,4,11,2,11],["08D",1,3,0,4,11,2,11],["0BB",1,2,0,4,12,2,12],["0D0",1,3,0,4,11,2,11]]},
3:{x:4,m:[["015",1,4,0,4,11,2,11],["02C",1,3,0,4,11,2,11],["078",1,3,1,0,1,0,1],["08C",1,3,0,4,10,2,10],["0DC",1,2,0,4,11,1,11]]},
4:{x:4,m:[["01B",1,3,0,4,12,2,12],["040",1,4,1,0,1,0,1],["078",1,3,1,0,1,0,1],["0A7",1,1,0,4,11,1,11],["0B1",1,2,0,4,11,2,11]]},
5:{x:4,m:[["080",1,2,0,4,11,2,11],["088",1,2,0,4,12,2,12],["092",1,3,0,4,11,2,11],["0A7",1,2,0,4,12,2,12],["0C9",1,2,0,4,11,1,11]]},
6:{x:4,m:[["02E",1,3,0,4,11,2,11],["06B",1,3,0,4,12,2,12],["0B2",1,2,0,4,12,2,12],["0C0",1,2,0,4,10,1,10],["0DF",1,3,0,4,12,2,12]]},
7:{x:4,m:[["0AA",1,1,0,4,12,2,12],["0C0",1,3,0,4,10,2,10],["0C3",1,2,0,4,12,2,12],["0C6",1,2,0,4,11,1,11],["0DF",1,2,0,4,12,2,12]]},
8:{x:3,m:[["0C3",1,2,0,4,12,2,12],["0D5",1,2,0,4,12,2,12],["0D6",1,1,0,4,11,1,11],["0DA",1,1,0,4,12,2,12],["0FC",1,2,0,4,12,2,12]]},
9:{x:3,m:[["0B5",1,2,0,4,11,1,11],["0D6",1,1,0,4,11,1,11],["0F9",1,2,0,4,11,1,11],["0FC",1,2,0,4,11,1,11],["109",1,1,0,4,11,1,11]]},
10:{x:3,m:[["0C7",1,2,0,4,11,1,11],["0F9",1,2,0,4,11,1,11],["0FC",1,2,0,4,11,1,11],["109",1,1,0,4,11,1,11],["144",1,1,0,4,11,1,11]]},
11:{x:3,m:[["0AB",1,1,0,4,12,1,12],["0C7",1,2,0,4,11,1,11],["0F9",1,2,0,4,11,1,11],["144",1,1,0,4,11,1,11],["14D",1,1,0,4,11,1,11]]},
12:{x:3,m:[["0AB",1,1,0,4,12,1,12],["0C7",1,2,0,4,11,1,11],["0E7",1,1,1,0,1,0,1],["0EE",1,1,0,4,11,1,11],["14D",1,1,0,4,12,1,12]]},
},
};
const GROTTO_SUPPORT={
1:{
1:[["00B",1,4,3,21],["00E",1,3,4,21],["022",1,4,3,21],["082",1,2,4,21],["08C",1,3,4,21,["100",1,3,3,21]]],
2:[["036",1,4,3,21],["03B",1,3,3,21],["063",1,2,4,21],["087",1,2,4,21],["0BD",1,1,4,21,["08A",1,2,3,21]]],
3:[["034",1,4,4,21],["083",1,2,4,21],["08B",1,2,3,21],["099",1,2,3,21],["101",1,3,3,21],["0BD",1,1,4,21]],
4:[["076",1,3,3,21],["07C",1,3,3,21],["080",1,2,4,21],["0AE",1,1,4,21],["0D9",1,1,4,21,["064",1,2,3,21]]],
5:[["052",1,3,4,21],["07D",1,3,3,21],["0B6",1,3,3,21],["0C5",1,3,3,21],["0DD",1,2,4,21],["0AE",1,1,4,21]],
6:[["02F",1,4,4,21],["089",1,2,4,21],["097",1,2,4,21],["0A9",1,2,3,21],["105",1,2,3,21],["0DF",1,1,3,21]],
7:[["04D",1,2,2,34],["089",1,2,6,34],["0B4",1,1,7,34],["0B7",1,2,6,34],["0D5",1,3,7,34],["0AA",1,2,6,34]],
8:[["037",1,3,3,33],["0C6",1,3,6,33],["0F5",1,1,5,33],["102",1,2,6,33],["109",1,1,7,33],["0AF",1,1,6,33]],
9:[["0AF",1,1,5,35],["0ED",1,1,7,35],["109",1,1,6,35],["14E",1,1,7,35],["0F5",1,1,5,35],["0C6",1,3,5,35]],
10:[["0B5",2,4,2,27],["0ED",1,2,6,27],["0F1",1,1,7,27],["14E",1,1,6,27],["141",1,2,6,27]],
11:[["035",1,4,3,33],["0D7",1,1,7,33],["0E2",1,1,7,33],["0ED",1,3,5,33],["0F1",1,1,6,33],["14E",1,1,5,33]],
12:[["0D7",1,1,6,31],["0E2",1,1,6,31],["0EB",1,1,7,31],["0F1",1,1,5,31],["149",1,1,7,31]]
},
2:{
1:[["053",1,2,3,16],["084",1,3,3,16],["096",1,2,4,16],["0BA",1,2,4,16],["0DC",1,1,2,16]],
2:[["02A",1,4,4,17],["09F",1,2,4,17],["0A4",1,1,3,17],["0C8",1,1,4,17],["0BC",1,2,2,17]],
3:[["04C",1,3,1,20],["0A3",1,2,6,20],["0B1",1,2,7,20,["032",1,3,6,20]]],
4:[["034",1,4,4,17],["062",1,4,4,17],["086",1,3,3,17],["08F",1,3,4,17],["0AC",1,1,2,17]],
5:[["062",1,4,4,20],["094",1,2,4,20],["0B2",1,2,4,20],["0CB",1,2,4,20],["0DD",1,1,2,20],["097",1,2,2,20]],
6:[["097",1,2,4,21],["0A6",1,1,3,21],["0BC",1,2,3,21],["0D5",1,2,3,21],["105",1,2,4,21],["0B2",1,2,4,21]],
7:[["01B",1,3,1,19],["0B8",1,1,4,19],["0DE",1,1,4,19],["105",1,2,3,19],["141",1,1,3,19],["0A6",1,1,4,19]],
8:[["035",1,3,3,31],["04D",1,2,2,31],["0A8",1,1,6,31],["0B8",1,2,7,31],["141",1,2,7,31],["0DE",1,1,6,31]],
9:[["035",1,2,5,31],["0B8",1,2,6,31],["0C2",1,2,7,31],["0EF",1,2,7,31],["141",1,2,6,31]],
10:[["04D",1,3,1,32],["0C2",1,2,6,32],["0EF",1,3,6,32],["0FE",1,2,7,32],["14A",1,1,7,32],["0FC",1,2,5,32]],
11:[["0B9",1,2,1,29],["0EF",1,3,7,29],["0FE",1,2,7,29],["14A",1,1,7,29],["0C2",1,2,7,29]],
12:[["0E4",1,1,7,27],["0E5",1,1,7,27],["0F2",1,2,1,27],["035",1,4,6,27],["0FE",1,2,6,27]]
},
3:{
1:[["008",1,4,3,18],["067",1,4,4,18],["06A",1,4,4,18],["06D",1,3,3,18],["05C",1,4,4,18]],
2:[["012",1,4,4,20],["05F",1,3,3,20],["065",1,2,3,20],["072",1,2,4,20],["0CA",1,2,3,20],["06A",1,4,3,20]],
3:[["068",1,4,4,23],["06D",1,3,3,23],["0A5",1,1,3,23],["0E8",1,4,4,23],["0E9",1,2,4,23],["054",1,2,5,23]],
4:[["056",1,2,3,18],["0A2",1,2,4,18],["0A5",1,1,5,18],["0D9",1,1,3,18],["0BE",1,1,3,18]],
5:[["031",1,4,3,21],["0BE",1,1,4,21],["0CC",1,2,3,21],["0D9",1,1,4,21],["103",1,2,4,21],["0AD",1,1,3,21]],
6:[["0B2",1,2,4,21],["0B7",1,1,3,21],["0C1",1,2,3,21],["0CC",1,2,4,21],["103",1,2,3,21],["0AD",1,1,4,21]],
7:[["02F",1,3,3,21],["0B7",1,1,4,21],["0C1",1,2,4,21],["0CE",1,3,4,21],["0DE",1,1,3,21],["05D",1,3,3,21]],
8:[["05D",1,4,6,36],["0C4",1,2,5,36],["0E0",1,2,5,36],["0F3",1,2,7,36],["143",1,1,7,36],["02F",1,4,6,36]],
9:[["0B8",1,2,6,36],["0E0",1,2,5,36],["0F7",1,2,7,36],["0FA",1,2,7,36],["143",1,2,6,36],["0C4",1,2,5,36]],
10:[["0B9",1,2,1,29],["0F6",1,2,7,29],["0F7",1,1,7,29],["0FA",1,2,7,29],["143",1,2,7,29]],
11:[["0EC",1,1,7,30],["0F6",1,2,6,30],["0FA",1,3,5,30],["145",1,1,7,30],["0F7",1,3,5,30]],
12:[["0EC",1,2,6,27],["0F4",1,1,7,27],["0F8",1,2,6,27],["145",1,1,7,27],["0F2",1,4,1,27]]
},
4:{
1:[["03D",1,4,3,21],["05E",1,3,4,21],["09D",1,2,4,21],["0CF",1,2,4,21],["104",1,2,3,21,["04B",1,2,3,21]]],
2:[["051",1,2,3,21],["095",1,2,4,21],["09E",1,2,4,21],["0B3",1,2,3,21],["0D4",1,2,3,21],["101",1,2,4,21]],
3:[["059",1,2,3,21],["06E",1,3,4,21],["0A2",1,2,4,21],["0CD",1,2,3,21],["104",1,2,4,21],["101",1,2,3,21]],
4:[["013",1,4,3,20],["05A",1,2,3,20],["0A0",1,2,4,20],["0FF",1,2,4,20],["106",1,1,4,20],["107",1,1,2,20]],
5:[["057",1,2,4,21],["060",1,3,3,21],["070",1,2,3,21],["0B4",1,2,3,21],["107",1,1,4,21],["0A9",1,2,4,21]],
6:[["057",1,2,3,21],["0A8",1,1,4,21],["0A9",1,2,3,21],["0B4",1,2,3,21],["102",1,2,4,21],["0CE",1,2,4,21]],
7:[["037",1,4,3,25],["0A8",1,1,4,25],["0AF",1,1,4,25],["0DA",1,1,5,25],["102",1,2,5,25],["0CE",1,2,4,25]],
8:[["0B5",1,4,2,33],["0DA",1,1,6,33],["0F3",1,2,5,33],["0F5",1,1,7,33],["14B",1,1,7,33],["037",1,4,6,33]],
9:[["0F0",1,2,7,31],["0F3",1,2,5,31],["0F5",1,1,6,31],["0F8",1,2,7,31],["14B",1,1,6,31]],
10:[["0F0",1,2,6,36],["0F8",1,2,6,36],["0FB",1,2,7,36],["10C",1,1,7,36],["14B",1,1,5,36],["0F5",1,1,5,36]],
11:[["0B0",1,1,7,36],["0F8",1,2,5,36],["0FB",1,2,6,36],["0FD",1,1,7,36],["10C",1,1,6,36],["0F0",1,2,5,36]],
12:[["0B0",1,1,7,29],["0FD",1,2,7,29],["108",1,1,7,29],["10C",1,1,7,29],["0B9",1,2,1,29]]
},
5:{
1:[["03E",1,4,4,21],["074",1,4,3,21],["07B",1,3,4,21],["07F",1,2,3,21],["0C8",1,1,4,21,["025",1,4,3,21]]],
2:[["086",1,3,3,21],["087",1,2,3,21],["08D",1,3,4,21],["0BB",1,2,4,21],["0D0",1,2,4,21],["02C",1,4,3,21]],
3:[["015",1,4,4,14],["02C",1,4,3,14],["08C",1,3,3,14],["0DC",1,1,4,14]],
4:[["01B",1,3,1,29],["0A7",1,2,7,29],["0B1",1,2,7,29],["088",1,2,7,29],["0DC",1,1,7,29]],
5:[["080",1,2,3,21],["088",1,2,4,21],["092",1,3,3,21],["0A7",1,2,3,21],["0C9",1,1,4,21],["02E",1,3,4,21]],
6:[["02E",1,4,5,24],["06B",1,4,3,24],["0B2",1,2,3,24],["0C0",1,2,4,24],["0DF",1,1,5,24],["0AA",1,1,4,24]],
7:[["0AA",1,1,3,21],["0C0",1,2,3,21],["0C3",1,2,4,21],["0C6",1,2,4,21],["0DF",1,2,3,21],["0D5",1,2,4,21]],
8:[["0C3",1,2,5,33],["0D5",1,3,5,33],["0D6",1,1,7,33],["0DA",1,1,6,33],["0FC",1,2,3,33],["0AF",1,1,7,33]],
9:[["0B5",2,3,2,34],["0D6",1,1,6,34],["0F9",1,2,7,34],["0FC",1,2,6,34],["109",1,1,7,34],["0AF",1,1,6,34]],
10:[["0C7",1,2,7,36],["0F9",1,2,6,36],["0FC",1,2,5,36],["109",1,1,6,36],["144",1,1,7,36],["0D6",1,1,5,36]],
11:[["0AB",1,1,7,36],["0C7",1,2,6,36],["0F9",1,2,5,36],["144",1,1,6,36],["14D",1,1,7,36],["109",1,1,5,36]],
12:[["0AB",1,1,6,29],["0C7",1,2,5,29],["0EE",1,1,7,29],["14D",1,1,6,29],["144",1,1,5,29]]
}
};
const SKILL_ID={攻撃:1,'攻撃(全体)':2,'攻撃(毒針)':3,とうこん討ち:4,'とうこん討ち(毒針)':5,はやぶさ斬り:6,メタル斬り:7,しっぷうづき:8,火ふき芸:9,ビッグバン:10,ドルマドン:11,メラガイアー:12,メラゾーマ:13,メラ:14,森羅万象斬:15,さばきの杖:16,なぎはらい:17,ザラキーマ:18,みのがす:19,おうえん:20,ギガブレイク:21,ジゴスパーク:22,らせん打ち:23,'双竜打ち (単体)':24,地這い大蛇:25,ギガスロー:26,ランドインパクト:27,シャイニングボウ:28,グランドネビュラ:29,マヒャデドス:30,マヒャド:31,ヒャダルコ:32,バギムーチョ:33,無心こうげき:34,愛のムチ:35,ゴッドスマッシュ:36,波紋演舞:37,オノむそう:38,パワフルスロー:39,マグマの杖:40,バックダンサー呼び:41,イオグランデ:43,一閃づき:48,ドルモーア:53,ドラゴン斬り:58,ためる:95};
const METAL_MONSTERS=new Set(['01B','04C','04D','0B5','0B9','0F2']);
const METAL_PADDING_DB=[
[SKILL_ID.攻撃,'メタスラの剣'],
[SKILL_ID.攻撃,'風林火山'],
[SKILL_ID.しっぷうづき,'メタスラのやり'],
[SKILL_ID.はやぶさ斬り,'メタスラの剣'],
[SKILL_ID.メタル斬り,''],
[SKILL_ID.メタル斬り,'はやぶさの剣'],
[SKILL_ID.とうこん討ち,'メタスラの剣'],
[SKILL_ID.とうこん討ち,'風林火山'],
[SKILL_ID.無心こうげき,'メタスラの剣'],
[SKILL_ID.無心こうげき,'風林火山'],
[SKILL_ID.火ふき芸,'miss','💨'],
[SKILL_ID.ビッグバン,'miss','💨'],
[SKILL_ID.ドルマドン,'miss','💨'],
[SKILL_ID.メラガイアー,'miss','💨'],
[SKILL_ID.マグマの杖,'miss','💨'],
[SKILL_ID.おうえん,''],
];
const SOLVER_ENTRIES=[
{id:SKILL_ID.攻撃},
{id:SKILL_ID['攻撃(全体)']},
{id:SKILL_ID['攻撃(毒針)'],needle:true},
{id:SKILL_ID.とうこん討ち},
{id:SKILL_ID['とうこん討ち(毒針)'],needle:true},
{id:SKILL_ID.はやぶさ斬り},
{id:SKILL_ID.メタル斬り},
{id:SKILL_ID.しっぷうづき},
{id:SKILL_ID.火ふき芸},
{id:SKILL_ID.ビッグバン},
{id:SKILL_ID.ドルマドン},
{id:SKILL_ID.メラガイアー},
{id:SKILL_ID.メラゾーマ},
{id:SKILL_ID.メラ},
{id:SKILL_ID.森羅万象斬},
{id:SKILL_ID.さばきの杖},
{id:SKILL_ID.なぎはらい},
{id:SKILL_ID.ザラキーマ},
{id:SKILL_ID.みのがす},
{id:SKILL_ID.おうえん},
{id:SKILL_ID.ギガブレイク},
{id:SKILL_ID.ジゴスパーク},
{id:SKILL_ID.らせん打ち},
{id:SKILL_ID['双竜打ち (単体)'],jp:'双竜打ち'},
{id:SKILL_ID.地這い大蛇},
{id:SKILL_ID.ギガスロー},
{id:SKILL_ID.ランドインパクト},
{id:SKILL_ID.シャイニングボウ},
{id:SKILL_ID.グランドネビュラ},
{id:SKILL_ID.マヒャデドス},
{id:SKILL_ID.マヒャド},
{id:SKILL_ID.ヒャダルコ},
{id:SKILL_ID.イオグランデ},
{id:SKILL_ID.バギムーチョ},
{id:SKILL_ID.ドルモーア},
{id:SKILL_ID.無心こうげき},
{id:SKILL_ID.ドラゴン斬り},
{id:SKILL_ID.愛のムチ},
{id:SKILL_ID.ゴッドスマッシュ},
{id:SKILL_ID.波紋演舞},
{id:SKILL_ID.オノむそう},
{id:SKILL_ID.パワフルスロー},
{id:SKILL_ID.マグマの杖},
{id:SKILL_ID.バックダンサー呼び},
];
const WEAPON_CAT_META={
"Sword":{"skl_a":60,"wmul":{"1":1.1}},
"Spear":{"skl_a":60,"wmul":{"2":1.1}},
"Bow":{"skl_a":60,"wmul":{"3":1.1}},
"Axe":{"skl_a":60,"wmul":{"4":1.1}},
"Knife":{"skl_a":60,"wmul":{"5":1.1}},
"Claws":{"skl_a":60,"wmul":{"6":1.1}},
"Staff":{"skl_a":60,"wmul":{"7":1.1}},
"Wand":{"skl_a":0,"wmul":{"8":1.1}},
"Fan":{"skl_a":60,"wmul":{"10":1.1}},
"Hammer":{"skl_a":60,"wmul":{"11":1.1}},
"Whip":{"skl_a":60,"wmul":{"12":1.1}},
"Boomerang":{"skl_a":60}
};
const WEAPON_META={
"はやぶさの剣":{"cat":"Sword","en":"Falcon blade","falcon":true,"a":26,"note":"⚔"},
"メタスラの剣":{"cat":"Sword","en":"Metal slime sword","metal":1,"a":110,"note":"🗡"},
"メタスラのやり":{"cat":"Spear","en":"Metal slime spear","metal":1,"a":115,"note":"🗡"},
"風林火山":{"cat":"Fan","en":"Attribeauty","metal":1,"antiBlk":true,"pri":1,"a":123,"note":"🌀"},
"きしんのまそう":{"cat":"Spear","en":"Poker","antiBlk":true,"a":144,"note":"🔱"},
"キラーピアス":{"cat":"Knife","en":"Falcon knife earrings","falcon":true,"a":1,"note":"💍","needDeath0":true},
"どくばり":{"cat":"Knife","en":"Poison needle","fixedDmg":1,"hits":1,"note":"🪡","needDeath0":true},
"剣":{"cat":"Sword","generic":true,"a":180},
"ヤリ":{"cat":"Spear","generic":true,"a":176},
"弓":{"cat":"Bow","generic":true,"a":178},
"オノ":{"cat":"Axe","generic":true,"a":178},
"短剣":{"cat":"Knife","generic":true,"a":155},
"ツメ":{"cat":"Claws","generic":true,"a":173},
"棍":{"cat":"Staff","generic":true,"a":170},
"杖":{"cat":"Wand","generic":true,"a":98},
"扇":{"cat":"Fan","generic":true,"a":164},
"ハンマー":{"cat":"Hammer","generic":true,"a":174},
"ムチ":{"cat":"Whip","generic":true,"a":140},
"ブーメラン":{"a":138,"cat":"Boomerang","generic":true},
"ドラゴンキラー":{"a":73,"cat":"Sword","wmul":{"1":1.2}},
"ホーリーランス":{"a":39,"cat":"Spear","wmul":{"7":1.2}},
"バトルフォーク":{"a":47,"cat":"Spear","wmul":{"10":1.2}},
"聖なるナイフ":{"a":18,"cat":"Knife","wmul":{"7":1.2}},
"バタフライダガー":{"a":38,"cat":"Knife","wmul":{"5":1.2}},
"うみなりの杖":{"a":25,"cat":"Wand","wmul":{"10":1.2}},
"女王のムチ":{"a":80,"cat":"Whip","wmul":{"12":1.2}},
"しゅらのこん":{"a":142,"cat":"Staff","wmul":{"9":1.2}},
"まよけのツメ":{"a":43,"cat":"Claws","wmul":{"9":1.2}},
"ドリルナックル":{"a":61,"cat":"Claws","wmul":{"6":1.2}},
"まじゅうのツメ":{"a":114,"cat":"Claws","wmul":{"2":1.2}},
"竜王のツメ":{"a":143,"cat":"Claws","wmul":{"1":1.2}},
"たつじんのオノ":{"a":87,"cat":"Axe","wmul":{"4":1.2}},
"ふんさいのおおなた":{"a":134,"cat":"Axe","wmul":{"11":1.2}},
"きょだいスパナ":{"a":64,"cat":"Hammer","wmul":{"6":1.2}},
"きょじんのハンマー":{"a":109,"cat":"Hammer","wmul":{"11":1.2}},
"ペンタグラム":{"a":89,"cat":"Boomerang","wmul":{"8":1.2}},
"かりうどの弓":{"a":70,"cat":"Bow","wmul":{"3":1.2}},
"天使の弓":{"a":142,"cat":"Bow","wmul":{"8":1.2}},
"最小攻撃力":{"a":3}
};
function solverATForCount(first,diff,n){return first+diff*Math.max(n-1,0);}
function solverRound2RemovalCost(total){return Math.floor(total/2);}
function solverBatFits(run,bat,roundCost){return run.actualAT+(run.r1Removal?roundCost:0)===bat;}
const TENSION=[
{eggs:1,lv:5,mul:1.5},
{eggs:2,lv:20,mul:2.5},
{eggs:3,lv:50,mul:4.0},
];
function tensionFlat(mul,lv){return tensionStage(mul)*(Math.floor((lv>0?lv:99)/10)+1);}
const SOLVER_DEF_RATIOS=[2,1.75];
function calcPhysicalDamageRange(x,y,mul){
const ratio=x>0?y/x:999;
if(ratio>=SOLVER_DEF_RATIOS[0])return{min:0,max:1};
if(ratio>=SOLVER_DEF_RATIOS[1])return{min:0,max:Math.floor(x/16)};
const z=Math.floor(Math.max(Math.floor(x/2)-Math.floor(y/4),0)*(mul||1)),eps=Math.floor(z/16)+1;
return{min:Math.max(0,z-eps),max:z+eps};
}
const SOLVER_DECAY_RATES=[1,0.8,0.6,0.4,0.2].map(Math.fround);
function atkDecay(sk,r,n){
const on=(sk.target==='A'||sk.target==='G')&&!sk.dmg&&!sk.fixedDmg&&sk.el!==12&&sk.id!==SKILL_ID.パワフルスロー;
if(!r)return on;
if(!on||!(n>1))return r;
const k=SOLVER_DECAY_RATES[Math.min(n-1,4)];
return{min:Math.trunc(Math.fround(r.min*k)),max:Math.trunc(Math.fround(r.max*k))||1};
}
function applyElementAndFource(d,skill,hex,fEls){
if(skill.fixedDmg)return d;
const mon=MONSTER_DB[hex];
if(!mon)return d;
if(skill.el)return Math.floor(d*mon.s[skill.el]/100);
if(!fEls)return d;
let best=d;
for(const el of fEls){const v=Math.floor(Math.floor(d*mon.s[el]/100)*1.1);if(v>best)best=v;}
return best;
}
function solverActionDamage(sk,hex,fEls,r,hits,mul,lv){
const min=r.min*hits,max=r.max*hits,head=(hits-1)*Math.floor(r.max*mul);
if(!(mul>1))return{min,max,head};
const metal=solverFieldMetal&&isMetalHex(hex),flat=metal?0:tensionFlat(mul,lv);
if(!metal&&r.pre){
const pre=r.pre,eff=r.plus1Eff||0,el=x=>applyElementAndFource(x,sk,hex,fEls);
return{min:el(Math.floor(pre.min*hits*mul)+flat)+eff*hits,max:el(Math.floor(pre.max*hits*mul)+flat)+eff*hits,head:hits>1?el(Math.floor(pre.max*(hits-1)*mul)+flat)+eff*(hits-1):0};
}
return{min:min>0?Math.floor(min*mul)+flat:min,max:max>0?Math.floor(max*mul)+flat:max,head:head+flat};
}
const SKILL_IDX={},SKILL_BY_ID=[];
const FOURCE_EL={};
const FOURCE_EN={};
const WEAPON_SKILLS={};
for(const wm of Object.values(WEAPON_META)){if(!WEAPON_SKILLS[wm.cat])WEAPON_SKILLS[wm.cat]=new Set();}
for(const s of SKILL_DB){
SKILL_IDX[s.jp]=s;
SKILL_BY_ID[s.id]=s;
if(s.addsEl)FOURCE_EL[s.id]=s.addsEl;
if(s.weapon==='Armamentalist'&&s.en)FOURCE_EN[s.id]=s.en;
if(s.cat!=='spell'&&s.cat!=='item'){
const isGlad=s.weapon==='Gladiator';
const isAtkS=s.id===SKILL_ID.攻撃&&s.target==='S';
for(const cat of Object.keys(WEAPON_SKILLS))if(s.weapon===cat||isGlad||isAtkS)WEAPON_SKILLS[cat].add(s.id);
}
}
for(const e of SOLVER_ENTRIES)if(e.jp)SKILL_IDX[e.jp]=SKILL_BY_ID[e.id];
function lookupSkill(key){return typeof key==='number'?SKILL_BY_ID[key]:SKILL_IDX[key];}
const SOLVER_WEAPON_INFO=Object.fromEntries(Object.entries(WEAPON_META).map(([eq,wm])=>{
const cat=WEAPON_CAT_META[wm.cat],info={cat:wm.cat,wmul:wm.wmul,types:Object.assign({},cat&&cat.wmul)};
for(const type in wm.wmul)info.types[type]=Math.max(info.types[type]||1,wm.wmul[type]);
for(const key of['antiBlk','falcon','fixedDmg','metal','pri','en'])info[key]=wm[key]===undefined&&cat?cat[key]:wm[key];
if(info.en===undefined&&wm.generic)info.en=wm.cat;
info.bonus=cat&&wm.a+cat.skl_a;
info.ready=!!wm.cat&&(info.fixedDmg?Number.isInteger(info.fixedDmg)&&info.fixedDmg>0&&Number.isInteger(wm.hits)&&wm.hits>0:!!cat&&Number.isInteger(wm.a)&&wm.a>=0&&Number.isInteger(cat.skl_a)&&cat.skl_a>=0&&info.bonus>=WEAPON_META['最小攻撃力'].a);
return[eq,info];
}));
function weaponMetaValue(eq,key){const w=SOLVER_WEAPON_INFO[eq];return w&&w[key];}
const SOLVER_PRI_WEAPONS=Object.keys(WEAPON_META).filter(eq=>weaponMetaValue(eq,'pri'));
function solverWeaponCompatible(sk,eq){
const w=SOLVER_WEAPON_INFO[eq];
if(!sk||!w||!w.ready)return false;
if(sk.equip)return eq===sk.equip;
const skills=WEAPON_SKILLS[w.cat];
return!w.fixedDmg&&!!skills&&skills.has(sk.id);
}
function actionPlus1(sk,eq){
if(sk&&sk.dmg)return 0;
else if(sk&&sk.metal)return 1;
else return weaponMetaValue(eq,'metal')?1:0;
}
function makeSolverAction({id,jp,en,at},hits=0){return{id,jp,en:en||jp,at:at?at[0]:0,equip:'',note:'',hits};}
const ACT_MERCY=makeSolverAction(lookupSkill(SKILL_ID.みのがす));
const ACT_EGG=makeSolverAction(lookupSkill(SKILL_ID.おうえん));
const ACT_ISSEN=makeSolverAction(lookupSkill(SKILL_ID.一閃づき),1);
const SOLVER_BASIC_SKILLS=[SKILL_ID.攻撃,SKILL_ID.とうこん討ち];
function getTensionTier(eggs){return TENSION[Math.max(1,Math.min(eggs,TENSION.length))-1];}
function tensionStage(mul){for(let i=TENSION.length-1;i>=0;i--)if(i?mul>=TENSION[i].mul:mul>1)return TENSION[i].eggs;return 0;}
function getFourceEls(source,fallback=null,damage=false){
if(damage)return source.el||source.fixedDmg?null:fallback;
const s=Array.isArray(source)?findInlineFource(source):source;
return(s&&FOURCE_EL[s.id])||fallback;
}
const SOLVER_STAT_FIELDS=[
{key:'atk',label:'ATK',min:7,solverOnly:true},
{key:'str',dom:'str',label:'STR',preset:0,min:4},
{key:'might',dom:'might',label:L02,preset:1,min:0},
{key:'agi',dom:'agi',label:'AGI',preset:2,min:4,actor:true},
{key:'mending',dom:'mend',label:L04,preset:3,min:0},
{key:'deft',dom:'deft',label:'Deftness',preset:4,min:1},
];
const VOC_STATS=[
{jp:'戦士',en:'Warrior',s:[504,300,278,300,421]},
{jp:'僧侶',en:'Priest',s:[301,300,512,700,416]},
{jp:'魔法使い',en:'Mage',s:[196,700,601,300,514]},
{jp:'武闘家',en:'Martial Artist',s:[499,300,700,300,465]},
{jp:'盗賊',en:'Thief',s:[399,300,610,381,612]},
{jp:'旅芸人',en:'Minstrel',s:[346,461,559,495,514]},
{jp:'ﾊﾞﾄﾙﾏｽﾀｰ',en:'Gladiator',s:[600,300,224,300,466]},
{jp:'ﾊﾟﾗﾃﾞｨﾝ',en:'Paladin',s:[454,300,173,464,219]},
{jp:'魔法戦士',en:'Armamentalist',s:[451,582,273,300,320]},
{jp:'ﾚﾝｼﾞｬｰ',en:'Ranger',s:[405,300,364,500,710]},
{jp:'賢者',en:'Sage',s:[302,537,318,508,267]},
{jp:'ｽｰﾊﾟｰｽﾀｰ',en:'Luminary',s:[248,377,561,618,469]},
{jp:'種ﾄﾞｰﾋﾟﾝｸﾞ',en:'Boosted',s:[999,999,999,999,999]},
];
const _solverStatDomains=new Map();
for(const field of SOLVER_STAT_FIELDS)_solverStatDomains.set(field.key,field);
const SOLVER_STAT_KEYS=SOLVER_STAT_FIELDS.filter(f=>!f.actor).map(f=>f.key);
const SOLVER_INPUT_FIELDS=SOLVER_STAT_FIELDS.filter(f=>!f.solverOnly);
const EXT_STATS=Object.fromEntries(SOLVER_STAT_KEYS.map(key=>[key,999]));
function deriveSolverAtk(str,equip,override,skill){
const w=SOLVER_WEAPON_INFO[equip];
if(!w||!w.ready||w.fixedDmg)return null;
if(override!==undefined&&(!skill||solverConditionStatKeys(skill,true).includes('atk')))return Number.isInteger(override)&&override>=0&&override<=999?override:null;
return Number.isInteger(str)&&str>=_solverStatDomains.get('str').min&&str<=999?Math.min(999,str+w.bonus):null;
}
function NEUTRAL_PARTY(){const agi=solverStatMin('agi');return[0,1,2,3].map(i=>({stats:{...EXT_STATS},agi:agi+3-i,lv:99,job:12,slot:i+1}));}
function maxCharLv(chars){return chars&&chars.length?Math.max(...chars.map(c=>c&&c.lv||99)):99;}
function actorAt(chars,assign,ci){return chars?chars[assign?assign[ci]:chars.length?ci%chars.length:ci]:undefined;}
function actorLv(chars,assign,ci){const c=actorAt(chars,assign,ci);return c&&c.lv?c.lv:maxCharLv(chars);}
function solverUseStatsEnabled(){return solverFlag('si_useStats');}
function readCharStatsFromDom(){
if(!solverUseStatsEnabled())return NEUTRAL_PARTY();
const v=id=>{const el=byId(id);return el?(el.validity&&el.validity.badInput?'NaN':el.value):undefined;};
const chars=[1,2,3,4].map(i=>{
const{agi,...stats}=Object.fromEntries(SOLVER_INPUT_FIELDS.map(f=>[f.key,Number(v('si_'+f.dom+i))]));
const atk=v('si_atk'+i),job=v('si_job'+i);
if(atk!==undefined&&atk.trim()!=='')stats.atkOverride=Number(atk);
return{stats,agi,lv:parseInt(v('si_t'+i))||99,job:job===undefined||job===''?null:parseInt(job),slot:i};
});
if(!solverConditionPartyDomainOK(chars))throw new RangeError(T('Invalid character stats.','角色能力不合法。','能力値が不正です。'));
return chars.sort(solverOrder.agi);
}
function isHitBased({target:t}){return t==='S'||t==='RS'||t==='RG'||t==='RA';}
function getHits(skill,hasDoubling){
if(!isHitBased(skill))return 1;
const doubled=skill.fh||skill.kph,range=skill.hitRange,fixed=range&&range.normalMin===range.max?range.max:0;
return hasDoubling&&!fixed&&doubled?doubled:skill.hit||fixed||(doubled?doubled/2:1);
}
function getEquipHitCount(sk,eq){
const w=SOLVER_WEAPON_INFO[eq];
return w&&w.fixedDmg?WEAPON_META[eq].hits:getHits(sk,!!(w&&w.falcon&&solverWeaponCompatible(sk,eq)));
}
function isSolverRandomTargetSkill(sk){return!!sk&&sk.target!=='S'&&isHitBased(sk);}
const METAL_ONLY_WEAPONS=new Set(Object.keys(WEAPON_META).filter(eq=>weaponMetaValue(eq,'metal')&&!weaponMetaValue(eq,'falcon')&&!weaponMetaValue(eq,'antiBlk')&&!weaponMetaValue(eq,'pri')&&!weaponMetaValue(eq,'fixedDmg')&&!weaponMetaValue(eq,'wmul')));
const METAL_PADDING=METAL_PADDING_DB.map(([id,eq,note])=>{const sk=lookupSkill(id);return[sk.jp,sk.en,eq==='miss'?sk.miss:solverATForCount(sk.at[0],sk.at[1],getEquipHitCount(sk,eq)),eq,WEAPON_META[eq]?WEAPON_META[eq].note:(note||''),id];});
const METAL_ACTION_KEYS=new Set(METAL_PADDING.filter(row=>row[2]>0).map(row=>row[5]+'\x1f'+row[2]+'\x1f'+row[3]));
const isMetalHex=(hex)=>METAL_MONSTERS.has(hex);
function isMetalExecutionAction(action){return!!action&&action.id===SKILL_ID.一閃づき;}
function isMetalActionSkill(action){
if(!action||action.supTarget||!(action.at>0))return false;
if(isMetalExecutionAction(action))return action.at===ACT_ISSEN.at;
return METAL_ACTION_KEYS.has(action.id+'\x1f'+action.at+'\x1f'+(action.equip||''));
}
function isSolverNonDamageRemoval(action,metal=solverFieldMetal){return action.id===SKILL_ID.ザラキーマ||action.id===SKILL_ID.みのがす||metal&&isMetalExecutionAction(action);}
function solverNeedleTargetOK(hex){return MONSTER_DB[hex].s[12]===0;}
function metalChipPerHit(sk,equip){
if(sk.el>0)return{min:0,max:0};
else if(actionPlus1(sk,equip))return{min:1,max:2};
else return{min:0,max:!sk.dmg&&!sk.fixedDmg?1:0};
}
const SolverActionGate=Object.freeze({
ally:['U','P','O'],
hits(action){return action&&action.hits>0?Math.floor(action.hits):1;},
locksGroup(sk){return!!sk&&(sk.target==='G'||(sk.target==='S'&&!sk.aimGroup));},
atError(v,sk,n,misses){
if(misses===undefined&&v.at===sk.miss)return null;
if(misses&&misses===n&&!Number.isFinite(sk.miss))return'at_mismatch';
const at=misses&&misses===n?sk.miss:solverATForCount(sk.at[0],sk.at[1],isHitBased(sk)?this.hits(v):n-(misses||0));
return v.at===at?null:'at_mismatch';
},
targetKind(sk){
if(!sk)return null;
const t=sk.target;
if(isSolverRandomTargetSkill(sk))return t;
else if(t==='A'||t==='G'||t==='S')return t;
else if(this.ally.includes(t))return t;
throw new Error('Unknown skill target kind: '+t);
},
targets(alive,action,{sk,tgt,random,metalAction,execute},positional=false){
if(random&&(alive.length!==1||action.tgtGroup!==undefined||sk.aimGroup||action.supTarget))return{targets:[],reason:'randomTarget'};
if(this.ally.includes(tgt))return{targets:[],reason:'noTarget'};
const mainMetalAlive=solverFieldMetal&&alive.some(x=>x.groupIdx===0&&isMetalHex(x.hex));
if(action.supTarget&&(!mainMetalAlive||tgt!=='S'||!(action.tgtGroup>0)||action.at===sk.miss||!METAL_ACTION_KEYS.has(sk.id+'\x1f'+sk.miss+'\x1fmiss')))return{targets:[],reason:'retarget'};
const finish=(targets)=>{
if(!targets.length)return{targets:[],reason:'tgtdead'};
if(action.needDeath0&&targets.some(t=>!solverNeedleTargetOK(t.hex)))
return{targets:[],reason:'death_not_zero'};
if(!solverFieldMetal)return{targets,reason:null};
let hitsMetal=false,hitsNonMetal=false;
for(const t of targets){if(isMetalHex(t.hex))hitsMetal=true;else hitsNonMetal=true;}
if(hitsMetal&&!hitsNonMetal&&!metalAction)
return{targets:[],reason:'metalRule'};
if(action.supTarget&&hitsMetal)return{targets:[],reason:'retarget'};
if(mainMetalAlive&&hitsNonMetal&&!metalAction&&!action.supTarget&&!(tgt==='A'&&hitsMetal))
return{targets:[],reason:'metalAim'};
return{targets,reason:null};
};
if(random||tgt==='A')return finish(alive);
const group=tgt==='G',metals=metalAction&&alive.filter(x=>isMetalHex(x.hex));
let candidates=metals&&metals.length?metals:alive,aim=this.locksGroup(sk)?action.tgtGroup:undefined;
if(!group&&mainMetalAlive&&execute&&metals&&metals.length)candidates=metals.filter(x=>x.groupIdx===0);
if(group?aim===undefined:!!sk&&!!sk.aimGroup){
const counts=[];
for(const t of group?candidates:alive)counts[t.groupIdx]=(counts[t.groupIdx]||0)+1;
if(group){
aim=-1;
for(let g=0;g<counts.length;g++)if(counts[g]>(counts[aim]||0))aim=g;
}else{
candidates=candidates.filter(t=>solverMayHit(action,sk,t,t.groupIdx,true,counts[t.groupIdx]));
if(!candidates.length)return{targets:[],reason:'soloGroup'};
}
}
if(aim!==undefined)candidates=candidates.filter(t=>t.groupIdx===aim);
if(group||candidates.length<2)return finish(candidates);
const options=[],check=solverFieldMetal||action.needDeath0;let failed=null;
for(let i=0;i<candidates.length;i++){
const candidate=candidates[i];
if(i&&solverEquivalentTarget(candidates[i-1],candidate,positional))continue;
const one=[candidate];
if(check){const r=finish(one);if(r.reason){if(!failed)failed=r;continue;}}
options.push(one);
}
if(!options.length)return failed||finish([]);
return{targets:options[0],options,reason:null};
},
mercyPhaseOK(phase,partial){
if(phase==='main')return!partial;
else if(phase==='partial')return!!partial;
else return true;
},
survivesBeforeHit(hits,head,hpLow){hits=Math.max(1,Math.floor(hits||1));return hits<=1||Math.floor(head||0)<hpLow;},
step(target,hits,dMin,dMax,head){
const hp=target.hp-Math.floor(dMin||0);
const hpLow=target.hpLow-Math.floor(dMax||0);
return{hp,hpLow,fullHits:this.survivesBeforeHit(hits,head,target.hpLow),uncertain:hpLow<=0&&hp>0,dead:hp<=0};
},
hitRejectReason(target,damage,action,sd,step,mainKilled){
if(step){
if(!step.fullHits||action.earlyKill&&!step.dead||sd.random&&!step.dead&&!step.uncertain)return'at_hit_count';
if((step.dead||step.uncertain)&&target.metal)return'metal_chip';
if(action.supTarget&&(step.dead||step.uncertain))return'retarget_kill';
if(!step.dead)return null;
}
if((!action||(step&&sd.numeric))&&damage<target.killFloor)return'kill_damage';
return action&&target.groupIdx!==0&&!mainKilled?'main_first':null;
},
commit(target,step){target.hp=step.hp;target.hpLow=step.hpLow;if(step.dead)target.alive=false;}
});
SKILL_DB.forEach(s=>SolverActionGate.targetKind(s));
const DMG_STAT={
might:[['might'],s=>s.might||0],
str:[['str'],s=>s.str||0],
'str+might':[['str','might'],s=>(s.str||0)+(s.might||0)],
'str+deft':[['str','deft'],s=>(s.str||0)+(s.deft||0)],
mending:[['mending'],s=>s.mending||0],
stat:[['might','mending'],s=>s.might||s.mending||0]
};
function getDamageStat(key,stats){const read=DMG_STAT[key];return read?read[1](stats):0;}
function solverDamageInput(sk,st){
const d=sk.dmg;
if(!d.m||d.b===d.m)return d.b;
const n=Math.max(d.lo,Math.min(getDamageStat(d.st,st),d.hi));
return d.b+Math.floor((n-d.lo)*(d.m-d.b)/(d.hi-d.lo));
}
function skillDamagePerHit(sk,action,hex,stats,fourceEls,n,metal=solverFieldMetal&&isMetalHex(hex)){
if(metal)return metalChipPerHit(sk,action.equip);
return calcSkillDamage(sk,stats,hex,fourceEls||null,actionPlus1(sk,action.equip),action.equip,n)||{min:0,max:0,none:true};
}
function buildSolverDamageOrders(action,sk,hits,actor,hexes,last,fEls){
const orders=[],eff=fEls&&actionPlus1(sk,action.equip);
for(let n=1;n<=last;n++){
const dmg={},dmgF=fEls?{}:dmg;
for(const hex of hexes){
const metal=solverFieldMetal&&isMetalHex(hex);
if(!MONSTER_DB[hex]||!actor&&!metal)dmg[hex]=dmgF[hex]={min:0,max:0};
else{
const hit=skillDamagePerHit(sk,action,hex,actor&&actor.stats,null,n,metal);
dmg[hex]=hit.none?{min:0,max:0}:{min:hit.min*hits,max:hit.max*hits,hit};
if(!fEls)continue;
if(metal)dmgF[hex]=dmg[hex];
else{
const lit=calcSkillDamage(sk,actor.stats,hex,fEls,eff,action.equip,n);
dmgF[hex]=lit?{min:lit.min*hits,max:lit.max*hits,hit:lit}:dmg[hex];
}
}
}
orders.push({dmg,dmgF});
}
return orders;
}
function monHpMin(hp){return Math.floor(hp*0.8);}
function forEachPoolEntry(rawPool,fn){
for(const e of rawPool)if(Array.isArray(e)){
if(typeof e[0]==='string')fn(e);
for(const x of e)if(Array.isArray(x)&&typeof x[0]==='string')fn(x);
}
}
function getEncounterSupportPool(env,mr){
const supportPool=[],seen=new Set(),byEnv=GROTTO_SUPPORT[env];
let denominator=0;
forEachPoolEntry(byEnv&&byEnv[mr]||[],e=>{
if(seen.has(e[0]))return;
seen.add(e[0]);
denominator=denominator||e[4]||0;
supportPool.push({hex:e[0],min:e[1],max:e[2],weight:e[3]||0,index:supportPool.length});
});
return{supportPool,denominator};
}
function getEncounterModel(env,mr,hex){
const byEnv=GROTTO_BATTLE[env],info=byEnv&&byEnv[mr],entry=info&&info.m.find(e=>e[0]===hex);
if(!entry)return null;
const isAlone=entry[3]===1,ratio=(a,b)=>!isAlone&&entry[b]>0?entry[a]/entry[b]:0,p1=ratio(4,5),p2=ratio(6,7);
const{supportPool,denominator}=isAlone?{supportPool:[],denominator:0}:getEncounterSupportPool(env,mr);
return{hex,isAlone,max:info.x,mainMin:entry[1],mainMax:entry[2],supportPool,denominator,branches:[Math.max(0,1-p1-p2),p1,p2],metal:[...METAL_MONSTERS].some(id=>id===hex||supportPool.some(p=>p.hex===id))};
}
function trimGroups(groups,max){
const out=groups.slice();
let total=out.reduce((s,v)=>s+v,0),changed=true;
while(total>max&&changed){
changed=false;
for(let g=0;g<out.length&&total>max;g++){
const excess=total-max,remove=Math.min(excess>=12?4:excess>=9?3:excess>=6?2:1,out[g]-(g===0?1:0));
if(remove>0){out[g]-=remove;total-=remove;changed=true;}
}
}
return out;
}
function enumerateEncounterOutcomes(model){
if(!model)return[];
const{hex,max,mainMin,mainMax,supportPool,denominator,branches}=model;
const outcomes=new Map(),pMain=1/(mainMax-mainMin+1);
const add=(mainRaw,supports,counts,probability)=>{
if(!(probability>0))return;
const[M,...remaining]=trimGroups([mainRaw,...counts],max);
const survivors=supports.map((s,i)=>({...s,count:remaining[i]})).filter(s=>s.count>0).sort(solverOrder.index);
const kind=['A','B','C'][survivors.length];
const key=kind==='A'?'A_'+M:kind==='B'?'B_'+survivors[0].hex+'_'+M+'_'+survivors[0].count:'C_'+survivors[0].hex+'_'+survivors[0].count+'_'+survivors[1].hex+'_'+survivors[1].count+'_'+M;
const existing=outcomes.get(key);
if(existing){existing.probability+=probability;return;}
const group=(id,count,isMain)=>({hex:id,count,death:MONSTER_DB[id].s[12],isMain});
const monGroups=[group(hex,M,true),...survivors.map(s=>group(s.hex,s.count,false))];
outcomes.set(key,{supports:survivors,monGroups,total:groupTotal(monGroups),probability});
};
for(let m=mainMin;m<=mainMax;m++){
add(m,[],[],pMain*branches[0]);
if(!(denominator>0))continue;
if(branches[1]>0)for(const a of supportPool){
const p=pMain*branches[1]*a.weight/denominator/(a.max-a.min+1);
for(let n=a.min;n<=a.max;n++)add(m,[a],[n],p);
}
if(branches[2]>0)for(const a of supportPool)for(const b of supportPool){
const p=pMain*branches[2]*(a.weight/denominator)*(b.weight/denominator)/((a.max-a.min+1)*(b.max-b.min+1));
for(let na=a.min;na<=a.max;na++)for(let nb=b.min;nb<=b.max;nb++)add(m,[a,b],[na,nb],p);
}
}
return[...outcomes.values()].sort(solverOrder.encounter);
}
function solverInitialInstances(targets,fieldMetal){
const instances=[];
targets.forEach((t,groupIdx)=>{
const m=MONSTER_DB[t.hex],hp=m?m.s[0]:9999,hpLow=monHpMin(hp),killFloor=hp-hpLow+1,death=t.death!==undefined?t.death:m?m.s[12]:100;
const metal=fieldMetal&&isMetalHex(t.hex);
for(let k=0;k<(t.count||1);k++)instances.push({hex:t.hex,hp,hpLow,killFloor,alive:true,death,groupIdx,metal});
});
return instances;
}
let _solverFieldHexes=null;
let solverFieldMetal=true;
let _solverGroupCounts=null;
let _solverFieldTotal=null;
let _solverUseStats=true;
let _solverSearchIncomplete=false,_solverSearchLimited=false,raceMulKills=null;
let solverProofReach=-1;
let _solverGoldState=null,_solverVerdictMode=false,_solverResume=null,solverProof=null;
function solverApplyBuildContext(spec,run){
if(!spec)return{groupCounts:_solverGroupCounts?_solverGroupCounts.slice():null,fieldTotal:_solverFieldTotal,fieldHexes:_solverFieldHexes,useStats:_solverUseStats,fieldMetal:solverFieldMetal};
const prev=run&&solverApplyBuildContext();
_solverGroupCounts=spec.groupCounts?spec.groupCounts.slice():null;
_solverFieldTotal=spec.fieldTotal;
_solverUseStats=spec.useStats!==false;
_solverFieldHexes=spec.fieldHexes||null;
solverFieldMetal=spec.fieldMetal!==undefined?spec.fieldMetal:!_solverFieldHexes||_solverFieldHexes.some(isMetalHex);
if(run)try{return run();}finally{solverApplyBuildContext(prev);}
}
const solverGoldFound=()=>{const g=_solverGoldState;return!!(g&&g.gold);};
const solverOrangeOpen=()=>!_solverGoldState||(!!_solverGoldState.orange&&!_solverGoldState.gold);
const solverNoteGold=rating=>{if(rating==='gold'&&_solverGoldState&&!_solverGoldState.gold){_solverGoldState.gold=true;solverDeferredAssignments(_solverGoldState);}};
function solverVerdictGold(stop,proof){return!!(stop&&proof&&proof.rating==='gold');}
function solverResultVerdict(result){
if(!result||result.renderError||result.needsKillAll||result.needsBlockFallback)return null;
const s=result.solvable;
return s===true?true:s===null&&result.limited?'limit':s===false&&!result.incomplete?false:null;
}
function battleATContext(N,mapDeft,userDeft){
const canRound2=userDeft>=mapDeft,first=N+(canRound2?3:4);
return{canRound2,firstUnused:[first,first+1,first+2]};
}
function battleATBudgets(context,target){
const u=context.firstUnused;
return{d1:target-u[0],d2:target-u[1],d4:target-u[2]};
}
function battleATBudgetsForRun(context,runStart,runEnd){
const last=Math.max(runStart,runEnd);
const pick=(k)=>Math.min(Math.max(context.firstUnused[k],runStart),last)-context.firstUnused[k];
return{d1:pick(0),d2:pick(1),d4:pick(2)};
}
const battleATForCount=(budget,count)=>count===1?budget.d1:count<=3?budget.d2:budget.d4;
const SOLVER_ROUND_SIZE=4;
const SOLVER_MAX_ACTIONS=SOLVER_ROUND_SIZE*2;
function solverRoundStart(index){return index-index%SOLVER_ROUND_SIZE;}
function solverRoundCost(combo,total,r1Removal){return r1Removal&&combo.length>SOLVER_ROUND_SIZE?solverRound2RemovalCost(total):0;}
function solverAllowsRound2(mapDeft,canRound2){return canRound2===undefined?mapDeft<1000:!!canRound2;}
function solverRoundSpaces(bat,round2Cost,canRound2,stage,space,mercy=false){
const out=[],reserve=+mercy;
if(stage!=='r2')out.push(space('r1',bat,1,1,SOLVER_ROUND_SIZE-reserve));
if(stage!=='r1'&&canRound2){
const min=SOLVER_ROUND_SIZE+1,max=SOLVER_MAX_ACTIONS-reserve;
if(!mercy)out.push(space('r2a',bat,2,min,max));
if(round2Cost>0)out.push(space('r2b',bat-round2Cost,2-reserve,min-reserve,max));
if(mercy)out.push(space('r2a',bat,2,min,max));
}
return out;
}
function buildSolverExactHitVariants(base,firstAT,diffAT,maxHits,minEarlyHits){
const H=Math.max(1,Math.floor(maxHits||1)),out=[{...base,at:solverATForCount(firstAT,diffAT,H),hits:H}];
for(let h=Math.max(1,Math.floor(minEarlyHits||1));h<H;h++)out.push({...base,at:solverATForCount(firstAT,diffAT,h),hits:h,earlyKill:true,note:(base.note||'')+'⚡'+h+'hit'});
return out;
}
function solverBatShift(prev,next,costs,high,mixed,single){
for(const at of costs){
const offset=at>>>5,bits=at&31,end=Math.min(high,next.length-offset);
const mark=mixed&&!single.has(at);
for(let w=0;w<end;w++){
const v=prev[w];
if(!v)continue;
const i=w+offset,lo=v<<bits;
next[i]|=lo;
if(mark)mixed[i]|=lo;
if(bits&&i+1<next.length){
const hi=v>>>(32-bits);
next[i+1]|=hi;
if(mark)mixed[i+1]|=hi;
}
}
}
}
function solverBatTable(T,round2,after,table){
const key=solverFast&&T+':'+(round2?2:1);
if(!table&&solverFast)table=solverBatTables.get(key);
if(table&&table.full)return table;
if(!table){
const forms=new Map(),add=(at,sk,miss)=>solverMapEntry(forms,at,()=>[]).push({sk,miss});
for(const sk of SKILL_DB){
if(!sk.at)continue;
let count;if(!isHitBased(sk))count=T;else if(isSolverRandomTargetSkill(sk)&&sk.hitRange)count=sk.hitRange.max;else count=Math.max(getHits(sk,false),getHits(sk,true),sk.hitRange?sk.hitRange.max:1,sk.hit||1);
for(let n=1;n<=count;n++)add(solverATForCount(sk.at[0],sk.at[1]||0,n),sk,false);
if(Number.isFinite(sk.miss))add(sk.miss,sk,true);
}
const slots=round2?SOLVER_MAX_ACTIONS:SOLVER_ROUND_SIZE,ats=[...forms.keys()].filter(at=>at>0).sort(solverOrder.numberDesc);
const singles=ats.filter(at=>forms.get(at).every(f=>SolverActionGate.targetKind(f.sk)==='S'&&f.sk.dmg&&solverConditionStatKeys(f.sk).length<=1));
table={forms,slots,ats,singles,size:ats[0]*slots+1};
if(solverFast)solverBatTables.set(key,table);
}
const{ats,slots,size}=table,max=ats[0];
if(after>max*(slots-1))return table;
const single=new Set(table.singles),words=(size+31)>>>5;
const free=new Uint32Array(words),mixed=new Uint32Array(words);
let sums=new Uint32Array(words),next=new Uint32Array(words);
sums[0]=1;
for(let k=0;k<slots;k++){
const high=(k*max>>>5)+1;
for(let w=0;w<high;w++)free[w]|=sums[w];
next.fill(0);
solverBatShift(sums,next,ats,high,k+1===slots?mixed:null,single);
const tmp=sums;sums=next;next=tmp;
}
const open=new Uint8Array(size),full=new Uint8Array(size),tight=[];
for(let v=0;v<size;v++){
const word=v>>>5,shift=v&31;
open[v]=((free[word]|mixed[word])>>>shift)&1;
full[v]=(sums[word]>>>shift)&1;
if(full[v]&&!open[v])tight.push(v);
}
table.ats=null;table.open=open;table.full=full;table.tight=tight;
table.reaches=bat=>!!(open[bat]||full[bat]);
return table;
}
function solverLongBat(T,bat){return T>1&&!solverBatTable(T,false).reaches(bat);}
function solverBatUniqueCosts(table,sum){
if(sum>=table.size)return false;
const cache=table.singleCosts||(table.singleCosts=new Map());
if(cache.has(sum))return cache.get(sum);
const costs=table.ats||table.singles,picked=[];
let only=null,multiple=false;
const visit=(start,slots,left)=>{
if(!slots){
if(left===0){if(only)multiple=true;else only=picked.slice();}
return;
}
if(start>=costs.length||left<slots*costs[costs.length-1])return;
for(let i=start;i<costs.length&&!multiple;i++){
const at=costs[i];
if(at*slots<left)break;
if(at>left)continue;
picked.push(at);visit(i,slots-1,left-at);picked.pop();
}
};
visit(0,table.slots,sum);
const answer=multiple||table.ats&&only&&only.some(at=>!table.singles.includes(at))?null:only||false;
cache.set(sum,answer);
return answer;
}
function solverBatDamageFits(costs,table,monsters,damage){
if(!damage.hp){
if(!monsters.every(hex=>Number.isFinite(MONSTER_DB[hex].s[0])&&monHpMin(MONSTER_DB[hex].s[0])>0))return true;
damage.hp=monsters.map(hex=>monHpMin(MONSTER_DB[hex].s[0]));
}
const actions=[];
let total=0;
for(const at of costs){
let row=damage.get(at);
if(!row){
row=[];
for(const hex of monsters){
const first=monsters.indexOf(hex);
if(first<row.length){row.push(row[first]);continue;}
let upper=0;
for(const f of table.forms.get(at)){
if(f.miss)continue;
const sk=f.sk,d=sk.dmg,scale=MONSTER_DB[hex].s[sk.el];
if(!d||!d.rises||d.st==='stat'||d.m&&d.m<d.b||!sk.el||!(scale>=0)||sk.at[1]||sk.hitRange||getHits(sk,true)!==1)return true;
const hit=skillDamagePerHit(sk,{id:sk.id,jp:sk.jp,at,equip:'',hits:1},hex,EXT_STATS,null,1,false);
if(hit.none||!Number.isFinite(hit.max))return true;
upper=Math.max(upper,hit.max);
}
row.push(upper);
}
row.max=Math.max(...row);
damage.set(at,row);
}
total+=row.max;
actions.push(row);
}
if(total<damage.hp.reduce((sum,h)=>sum+h,0))return false;
const remaining=damage.hp.slice();
actions.sort((a,b)=>b.max-a.max);
const allocate=(slot,left)=>{
if(!left)return true;
if(actions.length-slot<left)return false;
const row=actions[slot];
let useful=false;
for(let i=0;i<remaining.length;i++)if(remaining[i]>0&&row[i]>0){
useful=true;
const hpBefore=remaining[i];
remaining[i]-=row[i];
if(allocate(slot+1,left-Number(remaining[i]<=0)))return true;
remaining[i]=hpBefore;
}
return!useful&&allocate(slot+1,left);
};
return allocate(0,remaining.length);
}
function solverBatStructureFeasible(table,sum,monsters,chars){
const points=chars&&chars.map(c=>c.stats);
const inputs=solverFast&&points&&new Map();
if(inputs)for(const at of table.singles)for(const{sk}of table.forms.get(at))if(!inputs.has(sk))inputs.set(sk,[...new Set(points.map(st=>solverDamageKey(sk,st)))].sort(solverOrder.numberDesc).join(','));
const party=inputs?[...inputs.values()].join(';'):'';
const known=solverFast&&solverMapEntry(solverBatFeasible,table),key=known&&Number(solverFieldMetal)+'|'+monsters.join(',')+'|'+party;
const cached=known&&known.get(key);
if(cached)return!!(cached[sum>>>5]&(1<<(sum&31)));
const reach=(sk,hex)=>{
const id=solverFast&&Number(solverFieldMetal)+'|'+sk.id+'|'+hex+'|'+(inputs?inputs.get(sk):'');
let r=solverFast&&solverBatReach.get(id);
if(r)return r;
r={zero:false,hit:false};
const stat=solverConditionStatKeys(sk)[0],action={id:sk.id,jp:sk.jp,at:sk.at[0],equip:'',hits:0};
const ends=!points&&sk.dmg&&sk.dmg.rises&&sk.dmg.st!=='stat'&&(!sk.el||MONSTER_DB[hex]&&MONSTER_DB[hex].s[sk.el]>=0);
for(let v=points?0:stat?solverStatMin(stat):0,last=points?points.length-1:stat?999:0;v<=last&&!(r.zero&&r.hit);v++){
const d=skillDamagePerHit(sk,action,hex,points?points[v]:stat?{...EXT_STATS,[stat]:v}:EXT_STATS,null);
if(d.none||!Number.isFinite(d.min)||!Number.isFinite(d.max))r.zero=r.hit=true;
else if(d.max===0)r.zero=true;
else if(d.min>0)r.hit=true;
if(ends&&d.max>=0&&v<last)v=last-1;
}
if(solverFast)solverCachePut(solverBatReach,id,r,256);
return r;
};
const hits=monsters.map(()=>[]),spare=[];
for(const at of table.singles){
let usable=false;
for(let m=0;m<monsters.length;m++){
let hit=false;
for(const f of table.forms.get(at)){
const r=reach(f.sk,monsters[m]);
if(f.miss?r.zero:r.hit){usable=true;if(!f.miss){hit=true;break;}}
}
if(hit)hits[m].push(at);
}
if(usable)spare.push(at);
}
const words=(table.size+31)>>>5;
let prev=new Uint32Array(words),next=new Uint32Array(words),high=0;
prev[0]=1;
for(let slot=0;slot<table.slots;slot++){
const costs=slot<hits.length?hits[slot]:spare;
next.fill(0);
solverBatShift(prev,next,costs,(high>>>5)+1);
[prev,next]=[next,prev];
if(!costs.length)break;
high+=costs[0];
}
if(monsters.length>table.slots)prev.fill(0);
else if(!solverFieldMetal&&spare.length){
const damage=new Map();
for(const value of table.tight){
if(!known&&value!==sum)continue;
const word=value>>>5,bit=1<<(value&31);
if(!(prev[word]&bit))continue;
const costs=solverBatUniqueCosts(table,value);
if(costs&&!solverBatDamageFits(costs,table,monsters,damage))prev[word]&=~bit;
}
}
if(known)solverCachePut(known,key,prev,256);
return!!(prev[sum>>>5]&(1<<(sum&31)));
}
const solverBatElements=[...new Set(SKILL_DB.filter(sk=>sk.dmg&&sk.el&&sk.miss>0).map(sk=>sk.el))];
function solverFieldATBudget(table,groups,metal){
let count=0,total=0,largest=0,hit=0,zero=0;
for(const g of groups){
const n=g.count||1;
total+=n;largest=Math.max(largest,n);
if(metal&&isMetalHex(g.hex)){count+=n;continue;}
let immune=solverFast?solverBatElementsByHex.get(g.hex):undefined;
if(immune===undefined){
immune=0;
for(let i=0;i<solverBatElements.length;i++)if(MONSTER_DB[g.hex].s[solverBatElements[i]]===0)immune|=1<<i;
if(solverFast)solverBatElementsByHex.set(g.hex,immune);
}
hit|=~immune;zero|=immune;
}
if(count>table.slots)return new Uint32Array(0);
if(count)zero=-1;
const known=solverFast&&solverMapEntry(solverFieldATBudgets,table),key=known&&count+','+hit+','+zero+','+largest;
let reach=known&&known.get(key);
if(!reach){
const costs=[];
if(count===total){
for(const v of solverMetalPadForms(null,false))if(v.at>0&&!costs.includes(v.at))costs.push(v.at);
}else for(const[at,forms]of table.forms)if(at>0&&forms.some(f=>{
if(!f.miss&&f.sk.target==='G'&&f.sk.at[1]>0&&at>solverATForCount(f.sk.at[0],f.sk.at[1],largest))return false;
const i=f.sk.dmg&&f.sk.miss>0?solverBatElements.indexOf(f.sk.el):-1;
return i<0||(1<<i)&(f.miss?zero:hit);
}))costs.push(at);
const words=(table.size+31)>>>5,start=count*ACT_ISSEN.at;
reach=new Uint32Array(words);
reach[start>>>5]=1<<(start&31);
for(let slot=count;slot<table.slots;slot++){
const next=reach.slice();
solverBatShift(reach,next,costs,words);
reach=next;
}
if(known)solverCachePut(known,key,reach,256);
}
return reach;
}
function solverBatField(groups,expanded){
if(expanded)return expanded.monsters||(expanded.monsters=groups.flatMap(g=>Array(g.count||1).fill(g.hex)));
let field=solverFast&&solverBatFields.get(groups);
if(field&&field.hex.length===groups.length){
let i=0;
while(i<groups.length&&groups[i]&&groups[i].hex===field.hex[i]&&groups[i].count===field.count[i])i++;
if(i===groups.length)return field;
}
const hex=[],count=[];
let total=0;
for(const g of groups){
if(!g||!g.hex||!MONSTER_DB[g.hex]||g.count!==undefined&&(!Number.isInteger(g.count)||g.count<=0))return null;
hex.push(g.hex);count.push(g.count);total+=g.count||1;
}
field={hex,count,total,tables:[],budgets:[]};
if(solverFast)solverBatFields.set(groups,field);
return field;
}
function solverBatUnreachable(render,chars){
const bat=render&&render.bat,groups=render&&render.monGroups||[];
if(!Number.isInteger(bat)||!(bat>0)||!groups.length)return false;
const field=solverBatField(groups);
if(!field||chars&&!chars.length)return false;
const round=+solverAllowsRound2(render.mapDeft,render.canRound2);
const after=round?bat-solverRound2RemovalCost(field.total):bat;
let table=field.tables[round];
if(!table){
table=solverBatTable(field.total,round,after);
if(!table.full){
const first=solverBatUniqueCosts(table,bat),second=after!==bat&&solverBatUniqueCosts(table,after);
if(first===false&&second===false)return true;
if(first!==null&&second!==null&&!chars&&render.metal===false){
const monsters=solverBatField(groups,field),damage=new Map();
if((!first||!solverBatDamageFits(first,table,monsters,damage))&&(!second||!solverBatDamageFits(second,table,monsters,damage)))return true;
}
solverBatTable(field.total,round,undefined,table);
}
field.tables[round]=table;
}
if(after>=table.size)return true;
const open=table.open[bat]||table.open[after];
if(!open&&!table.full[bat]&&!table.full[after])return true;
const metal=render.metal!==false,kind=2*round+(metal?1:0),reach=field.budgets[kind]||(field.budgets[kind]=solverFieldATBudget(table,groups,metal));
if(!(reach[bat>>>5]&(1<<(bat&31))||after>=0&&reach[after>>>5]&(1<<(after&31))))return true;
if(open)return false;
const monsters=solverBatField(groups,field);
const previous=solverFieldMetal;
solverFieldMetal=metal;
try{
return!(table.full[bat]&&solverBatStructureFeasible(table,bat,monsters,chars)||after!==bat&&table.full[after]&&solverBatStructureFeasible(table,after,monsters,chars));
}finally{solverFieldMetal=previous;}
}
function solverFlag(id){const el=byId(id);return!!(el&&el.checked);}
function solverMultiPlayerEnabled(){return solverFlag('si_multiPlayer');}
function isMultiTargetOnly(combo,assign){
const rounds=Math.ceil(combo.length/SOLVER_ROUND_SIZE);
for(let ci=0;ci<combo.length;ci++){
const id=combo[ci].id,sk=lookupSkill(id);
if(!sk||!sk.hiden)continue;
const loose=id!==SKILL_ID.おうえん&&assign===undefined,start=solverRoundStart(ci);
let c=1;
for(let cj=0;cj<ci;cj++){
if(combo[cj].id!==id)continue;
if(assign&&assign[cj]!==assign[ci])return true;
if(loose||solverRoundStart(cj)===start)c++;
}
if(c>(loose?rounds:1))return true;
}
return false;
}
function solverBlockRuleEnabled(){return!solverFlag('si_blockFallback');}
function solverFieldBlock(field,groups=false){let block=0;for(const t of field){if(groups&&!(t.count>0))continue;const b=MONSTER_DB[groups?t.hex:t].s[4];if(b>block)block=b;}return block;}
function solverActionAntiBlock(action,sk=lookupSkill(action.id)){
return(!!sk&&sk.blk===0)||(!!action.equip&&!!weaponMetaValue(action.equip,'antiBlk')&&!(sk&&sk.antiBlk===false));
}
function solverMayHit({tgtGroup},sk,g,i,anti=true,least,most=least){
if((!anti&&MONSTER_DB[g.hex].s[4])||(tgtGroup!==undefined&&tgtGroup!==i&&SolverActionGate.locksGroup(sk)))return false;
if(least===undefined)return true;
least=Math.max(1,least);
if(!sk||!sk.aimGroup)return least<=most;
for(let n=least;n<=most;n++)if(sk.aimGroup(n))return true;
return false;
}
function findInlineFource(combo){return combo.find(v=>v.at===0&&v.id&&FOURCE_EL[v.id])||null;}
function pickBestFource(hexId){
const mon=MONSTER_DB[hexId];
if(!mon)return null;
let best=null,bestMod=0;
for(const id in FOURCE_EL)for(const el of FOURCE_EL[id]){const mod=mon.s[el]||100;if(mod>bestMod){best=+id;bestMod=mod;}}
return bestMod>100?{id:best,jp:lookupSkill(best).jp,en:FOURCE_EN[best]||lookupSkill(best).jp}:null;
}
function solverTargetImmuneToElement(el,hex,whiff=false){const m=el>0&&MONSTER_DB[hex];return!!m&&(solverFieldMetal&&isMetalHex(hex)?whiff:m.s[el]===0);}
function solverCompatibleDefault(sk){
if(!sk)return'';
let result=sk.equip||'';
if(!result&&sk.at[0]!==0&&!((sk.dmg||sk.fixedDmg||sk.el===12)&&!WEAPON_SKILLS[sk.weapon])){
for(const eq in WEAPON_META)if(solverWeaponCompatible(sk,eq)){
if(WEAPON_META[eq].generic)return eq;
if(!result)result=eq;
}
}
return result;
}
const solverWeaponAddsPlus1=(sk,eq)=>!!sk&&!!actionPlus1(sk,eq)&&!actionPlus1(sk,'');
function solverTypeMul(sk,equip,mon,weaponOnly=false){
if(!mon)return 1;
const tmul=(sk&&sk.tmul&&sk.tmul[mon.t])||1;
const w=!(sk&&sk.dmg)&&SOLVER_WEAPON_INFO[equip||(sk&&WEAPON_SKILLS[sk.weapon]?solverDefaultEquip(sk):'')];
const wmul=(w&&w.types[mon.t])||1;
return wmul>tmul?wmul:weaponOnly?1:tmul;
}
function solverUsesWeaponMultiplier(combo,hexId){const mon=MONSTER_DB[hexId];return combo.some(v=>!v.defend&&solverTypeMul(lookupSkill(v.id),v.equip,mon,true)>1);}
function solverRaceMulIndex(combo,check=false){
let found=-1;
for(let i=0;i<combo.length;i++){
if(!weaponMetaValue(combo[i].equip,'wmul'))continue;
if(!check)return i;
if(found>=0||(i!==combo.length-1&&combo[combo.length-1].id!==SKILL_ID.みのがす))return null;
found=i;
}
return found;
}
const _actionPri=v=>{const sk=lookupSkill(v.id);return(sk&&sk.pri)||(v.equip&&weaponMetaValue(v.equip,'pri'))||0;};
function priOrderOK(combo){
let prev=combo.length?_actionPri(combo[0]):0;
for(let i=1;i<combo.length;i++){const pri=_actionPri(combo[i]);if(i%SOLVER_ROUND_SIZE&&pri>prev)return false;prev=pri;}
return true;
}
function getRankOrderValue(r){return r==='gold'?2:r==='orange'?1:0;}
function solverFinalActionIndex(combo,damageOnly=false,numeric=false){
if(damageOnly){for(let ci=combo.length-1;ci>=0;ci--)if(combo[ci].at>0&&(!numeric||!isSolverNonDamageRemoval(combo[ci])))return ci;return undefined;}
const ci=combo.length-1,v=combo[ci];
return v&&(v.at>0||v.id===SKILL_ID.みのがす)?ci:undefined;
}
function solverChipActionIndex(combo,results,finish){
let start=0;
while(start<finish&&_actionPri(combo[start])>0)start++;
if(results===null){
for(let i=start;i<finish;i++){
const v=combo[i];
if(v.at>0&&v.equip!=='miss'&&!isSolverNonDamageRemoval(v))return i;
}
return-1;
}
for(const r of results||[]){
if(r.ci>=finish)break;
if(r.ci<start||r.kind!=='damage'||r.hitCount===0||r.miss==='all'||isSolverNonDamageRemoval(combo[r.ci]))continue;
if(r.targets.length&&r.targets.every(t=>t.outcome==='alive'))return r.ci;
}
return-1;
}
function sortComboByPriority(combo){
if(priOrderOK(combo))return combo;
const pri=combo.map(_actionPri);
const sorted=combo.map((_,i)=>i).sort((a,b)=>solverRoundStart(a)-solverRoundStart(b)||pri[b]-pri[a]||a-b).map(i=>combo[i]);
if(combo.finishRank!==undefined)sorted.finishRank=combo.finishRank;
return sorted;
}
function finisherLastOrder(arr,fi){return fi==null||fi<0||fi>=arr.length-1?arr:[...arr.slice(0,fi),...arr.slice(fi+1),arr[fi]];}
function makeFinisherGate(combo){
const pri=combo.map(_actionPri),minPri=Math.min(...pri),early=combo.filter(v=>v.earlyKill).length,fin=solverRaceMulIndex(combo);
return fi=>pri[fi]===minPri&&early===(combo[fi].earlyKill?1:0)&&(fin<0||fi===fin);
}
function solverOutrunsLater(assign,ci){return assign.some((a,j)=>j>ci&&j<solverRoundStart(ci)+SOLVER_ROUND_SIZE&&a<assign[ci]);}
function solverConditionPartyDomainOK(party){
const statsOn=solverUseStatsEnabled(),inRange=(v,lo)=>Number.isInteger(v)&&v>=lo&&v<=999;
return party.every(c=>c.stats&&SOLVER_STAT_FIELDS.every(f=>f.solverOnly&&statsOn?c.stats[f.key]===undefined:inRange(f.actor?c[f.key]:c.stats[f.key],f.min))&&(c.stats.atkOverride===undefined||inRange(c.stats.atkOverride,0)));
}
function getSkillClassLock(action){const sk=lookupSkill(action.id);return sk&&sk.cat==='spell'&&Array.isArray(sk.cls)?sk.cls:null;}
function solverActorSlotOK(k,actor,job,locks,pri,state){
const sameRound=k%SOLVER_ROUND_SIZE,used=sameRound?state&15:0,bit=1<<actor,lock=locks[k];
if(used&bit||sameRound&&pri[k]===pri[k-1]&&actor<(state>>4&3))return-1;
const shift=6+actor*3;
let history=state&~63;
if(lock){
if(job===12){
if(k<SOLVER_ROUND_SIZE)history|=(k+1)<<shift;
else{
const previous=(state>>shift&7)-1;
if(previous>=0&&!locks[previous].some(job=>lock.includes(job)))return-1;
}
}else if(job===null||!lock.includes(job))return-1;
}
return history|actor<<4|used|bit;
}
function solverKathwackCasters(monGroups,chars,useStats){
return monGroups.every(g=>MONSTER_DB[g.hex].s[12]>0)?chars.filter(c=>!useStats||solverActorSlotOK(0,0,c.job,[getSkillClassLock({id:18})],[],0)>=0):[];
}
function solverConditionStatKeys(sk,atkOnly=false,combo,assign,ci,useStats=_solverUseStats,metal=solverFieldMetal){
if(!sk||sk.fixedDmg||(atkOnly&&(sk.dmg||sk.el===12||(metal&&isMetalExecutionAction(sk))||(sk.at&&sk.at[0]===0))))return[];
if(sk.dmg)return(DMG_STAT[sk.dmg.st]||[[]])[0].slice();
if(combo&&assign&&!useStats){
const own=combo[ci].equip||solverDefaultEquip(sk);
for(let j=0;j<combo.length;j++){
const u=combo[j],o=j!==ci&&assign[j]===assign[ci]&&u.at>0&&!isSolverNonDamageRemoval(u,metal)&&lookupSkill(u.id),w=o&&(u.equip||solverDefaultEquip(o));
if(!o||o.dmg||o.fixedDmg||w===own||weaponMetaValue(w,'fixedDmg')||METAL_ONLY_WEAPONS.has(u.equip))continue;
const key='atk@'+own;
if(!_solverStatDomains.has(key))_solverStatDomains.set(key,{key,weapon:own,min:_solverStatDomains.get('atk').min,max:999});
return[key];
}
}
return['atk'];
}
function solverVarReads(v,actor,keys){return v.index===actor&&(v.keys||[v.key]).some(key=>keys.includes(key));}
function cloneSolverConditionParty(party,vars,values,minimum=false){
const out=party.map(c=>({...c,stats:minimum?{...c.stats,...MIN_STATS}:{...c.stats}}));
if(vars)vars.forEach((v,i)=>{
const stats=out[v.index].stats,fields=_solverStatDomains.get(v.key).sum,prio=v.floor>v.legal;
if(!fields){stats[v.key]=values[i];return;}
let extra=values[i]-solverStatMin(v.key,0,prio);
for(const key of fields){const floor=solverStatMin(key,0,prio),share=Math.min(999-floor,extra);stats[key]=floor+share;extra-=share;}
});
return out;
}
function solverMercyLvReached(mon,casterLv){return!(mon.s[13]+7>casterLv);}
function solverMercyCanRemove(inst,casterLv){
const mon=inst.alive&&!(inst.death<=0)&&MONSTER_DB[inst.hex];
return!!mon&&!(mon.s[12]<=0)&&solverMercyLvReached(mon,casterLv);
}
function solverInsertMercy(c,k){
const n=c.length,trial=new Array(n+1);
k=Math.min(k,n);
for(let i=0;i<k;i++)trial[i]=c[i];
trial[k]=ACT_MERCY;
for(let i=k;i<n;i++)trial[i+1]=c[i];
return trial;
}
function solverMercyChipPrefixOK(actionResults){
const mercy=actionResults&&actionResults.find(r=>r.kind==='mercy');
return!!mercy&&mercy.targets.length>0&&mercy.remaining.length>0&&actionResults.every(r=>r.ci>=mercy.ci||r.targets.every(t=>t.outcome==='alive'));
}
function solverMercyIndex(combo,alternativesFor){
if(alternativesFor&&(alternativesFor.planType!=='mercy_first'||combo.some(v=>v.metalFirst)))return-1;
return combo.findIndex(v=>v.id===SKILL_ID.みのがす);
}
function solverBasicSkillForAT(at){return SOLVER_BASIC_SKILLS.find(id=>{const sk=lookupSkill(id);return sk&&sk.at[0]===at;})||null;}
function solverPlainForm(a){return a.at>0&&!a.needle&&!a.earlyKill&&a.equip!=='miss'&&!(solverFieldMetal&&isMetalExecutionAction(a));}
function solverBasicSkillOf(action){
if(!action||!solverPlainForm(action)||SOLVER_BASIC_SKILLS.includes(action.id))return null;
const sk=lookupSkill(action.id);
return sk&&!sk.dmg&&!sk.fixedDmg?solverBasicSkillForAT(action.at):null;
}
function solverPlanHeadTier(e,hexId){return(e.combo.some(solverBasicSkillOf)?2:0)+(solverUsesWeaponMultiplier(e.combo,hexId)?1:0);}
function solverStrongerHit(sk,action,hex,stats,repSk,basic){
return skillDamagePerHit(sk,action,hex,stats,null).min>skillDamagePerHit(repSk,basic,hex,stats,null).min;
}
function solverKillerFormOK(action,hex,stats){
const sk=lookupSkill(action.id),rep=!!sk&&isHitBased(sk)&&solverBasicSkillOf(action);
if(!rep)return true;
const statsOn=solverUseStatsEnabled();
if(statsOn&&!stats)return true;
return solverKillerComparison(action,hex,stats,sk,rep,statsOn);
}
const solverOrder={
numberDesc:(a,b)=>b-a,
at:(a,b)=>b.at-a.at,
length:(a,b)=>a.length-b.length,
index:(a,b)=>a.index-b.index,
low:(a,b)=>a.lo-b.lo,
agi:(a,b)=>b.agi-a.agi,
prioritySwap:(a,b)=>b.rep-a.rep||b.mul-a.mul,
encounter:(a,b)=>{
const x=a.supports,y=b.supports;
return x.length-y.length||x.length&&(x[0].index-y[0].index||x.length>1&&x[1].index-y[1].index)||0;
},
egg:(fin,slots)=>{
const chips=x=>Object.keys(x).filter(ci=>+ci!==fin).length;
return(a,b)=>{
const diff=chips(a)-chips(b);
if(diff||!slots)return diff||(b[fin]||1)-(a[fin]||1);
for(let i=slots.length-1;i>=0;i--){
const ci=slots[i],mul=(b[ci]||1)-(a[ci]||1);
if(mul)return mul;
}
return 0;
};
},
slots:facts=>(a,b)=>facts.get(a).slots.length-facts.get(b).slots.length,
swap:(a,b)=>a.genericSwap.parts.length-b.genericSwap.parts.length,
layer:(entry,planType,metalFallback)=>{
const{combo,battleProof}=entry,width=SOLVER_MAX_ACTIONS+1;
if(entry.fallbackKind||window._solverFallback||planType!=='kill_all'&&solverMercyIndex(combo)<0||metalFallback)entry.fallback=true;
const rank=getRankOrderValue((battleProof||entry.conditionProof).rating);
let moves=0;
for(const v of combo)if(v.at>0||isSolverNonDamageRemoval(v))moves++;
return((2-rank)*width+moves)*width+combo.length;
},
rank:(v,hexId,chars,vetoed,multi,chip=false)=>{
const sk=lookupSkill(v.id);
if(!sk||!(v.at>0)||isSolverNonDamageRemoval(v))return 5242879;
const eff=actionPlus1(sk,v.equip);
let stats=EXT_STATS,best=0;
if(!chars&&vetoed){
const w=WEAPON_META[v.equip];
stats={};
for(const key of SOLVER_STAT_KEYS)stats[key]=Math.max(_solverStatDomains.get(key).min,solverStatMin(key,0,true)-1);
if(w&&!w.generic&&w.a>=0)stats.atk=Math.min(999,stats.str+w.a);
}
for(let i=0,n=chars?chars.length:1;i<n;i++){
const d=calcSkillDamage(sk,chars?chars[i].stats:stats,hexId,null,eff,v.equip);
if(d&&d.max>best)best=d.max;
}
const damage=Math.min(1048575,best*SolverActionGate.hits(v));
if(chip)return damage;
const id=sk.baseSkillId!==undefined&&weaponMetaValue(v.equip||sk.equip,'fixedDmg')?sk.baseSkillId:v.id;
return(SOLVER_BASIC_SKILLS.includes(id)||solverBasicSkillOf(v)?0:sk.target==='S'?1:multi&&sk.target==='A'?2:3)*1048576+1048575-damage;
},
proof:rows=>(a,b)=>rows[a].buffCount-rows[b].buffCount||solverOrder.swap(rows[a],rows[b])||b-a,
axis:first=>(a,b)=>first[a]-first[b],
result:(hexId,chars,multi)=>(a,b)=>solverChipRank(a,hexId,chars,multi)-solverChipRank(b,hexId,chars,multi)
};
function solverVariablesFromRows(combo,assign,rows,below){
const vars=[];vars.activeSlots=0;
const seen=new Map();
for(const{ci,fields,driver}of rows){
vars.activeSlots|=1<<ci;
const index=assign[ci],domain=driver&&solverCombinedStat(rows,assign,index,driver);
for(const[key,legal]of domain?[[driver,domain.min]]:fields){
const id=index+':'+key,known=seen.get(id),prio=solverStatMin(key,combo[ci].equip,true);
if(known){known.legal=Math.max(known.legal,legal);known.prio=Math.max(known.prio,prio);known.floor=below?known.legal:known.prio;continue;}
const value={index,key,first:ci,legal,prio,floor:below?legal:prio,...(domain?{keys:domain.sum,ceiling:domain.max}:{})};
seen.set(id,value);
vars.push(value);
}
}
return vars;
}
function solverConditionStatUsage(combo,proof,targets,visit,useStats=_solverUseStats,metal=solverFieldMetal){
const actions=visit?null:[],assign=proof&&proof.assign,results=proof&&proof.actionResults||[],pathRows=proof&&proof.pathSig?proof.pathSig.split(';'):null;
const nonMetal=(targets||[]).some(g=>!metal||!isMetalHex(g.hex));
combo.forEach((action,ci)=>{
const index=assign?assign[ci]:undefined;
if(index===undefined)return;
const sk=lookupSkill(action.id),equip=action.equip||solverDefaultEquip(sk),result=results.find(r=>r.ci===ci);
const path=pathRows&&pathRows.find(v=>v.startsWith(ci+':d:'));
const silent=!sk||!(action.at>0)||metal&&isMetalExecutionAction(action)||!sk.dmg&&weaponMetaValue(equip,'fixedDmg')
||!(path?(path.match(/\b[0-9A-F]{3}\b/g)||[]).some(hex=>!metal||!isMetalHex(hex)):nonMetal)
||result&&Array.isArray(result.targets)&&!result.targets.some(t=>!metal||!isMetalHex(t.hex));
let stats=silent?[]:solverConditionStatKeys(sk,false,combo,assign,ci,useStats,metal);
const combined=stats.length&&proof&&proof.statBounds&&proof.statBounds.find(b=>b.index===index&&b.keys&&sk.dmg&&b.key===sk.dmg.st);
if(combined)stats=[combined.key];
if(visit)visit(ci,index,stats,sk);
else{
const offset=ci*3;
actions[offset]=equip;
actions[offset+1]=stats.length===1?stats[0]:stats.length?stats:null;
if(useStats&&stats[0]==='atk'){
const actor=proof.party[index].stats;
actions[offset+2]=deriveSolverAtk(actor.str,equip,actor.atkOverride);
}
}
});
return actions;
}
function makeEggOnPrefix(n,combo,mercyAt,limit,multiPlayer=solverMultiPlayerEnabled()){
if(n===null){
const tiers=[];
for(const tier of TENSION){
if(combo.length+tier.eggs>limit||!multiPlayer&&tier.eggs>1&&(tier.eggs>2||combo.length<SOLVER_ROUND_SIZE))break;
tiers.push(tier);
}
return tiers;
}
const eggs=Array(n).fill(ACT_EGG);
if(!combo)return eggs;
const together=multiPlayer||n<2,secondOnly=n>0&&combo.length>SOLVER_ROUND_SIZE&&combo[0].metalFirst&&mercyAt<0;
const out=!secondOnly&&together?[[...eggs,...combo]]:[];
if(out.length&&mercyAt>=0&&mercyAt<combo.length-1)out.push([...combo.slice(0,mercyAt+1),...eggs,...combo.slice(mercyAt+1)]);
if(together&&n>0&&combo.length>SOLVER_ROUND_SIZE&&mercyAt!==SOLVER_ROUND_SIZE-1)out.push([...combo.slice(0,SOLVER_ROUND_SIZE),...eggs,...combo.slice(SOLVER_ROUND_SIZE)]);
if(!secondOnly&&n===2&&combo.length>=SOLVER_ROUND_SIZE){
const r=SOLVER_ROUND_SIZE-1,m=mercyAt+1,cuts=[[0,r]];
if(m>0&&m<combo.length&&m!==r)cuts.push(m<r?[m,r]:[0,m]);
for(const[a,b]of cuts)out.push([...combo.slice(0,a),ACT_EGG,...combo.slice(a,b),ACT_EGG,...combo.slice(b)]);
}
return out;
}
function solverEggDamageAction(action,sk=action&&action.at>0&&lookupSkill(action.id)){return!!sk&&!(solverFieldMetal&&isMetalExecutionAction(action))&&sk.el!==12&&!sk.fixedDmg&&!weaponMetaValue(action.equip,'fixedDmg');}
function solverEggCanBenefit(action,targets,damage,fource,mainOnly){
const sk=action&&action.at>0&&lookupSkill(action.id);
if(!solverEggDamageAction(action,sk)||fource&&sk.el)return false;
if(!targets)return true;
return targets.some((t,i)=>{
if(!t||t.count===0||mainOnly&&t.groupIdx!==0)return false;
const hex=t.hex||t;
return!(solverFieldMetal&&isMetalHex(hex))&&solverMayHit(action,sk,t,t.groupIdx===undefined?i:t.groupIdx)&&(!damage||!!damage[hex]&&damage[hex].min>0);
});
}
function solverEggSource(v){return v.id===SKILL_ID.おうえん||v.id===SKILL_ID.ためる;}
function solverEggPass(v){return solverEggSource(v)||v.id===SKILL_ID.ザラキーマ||findInlineFource([v]);}
function solverEggCanReach(combo,eggCI,targetCI,assign,chars){
const egg=combo[eggCI];
if(!egg||!solverEggSource(egg)||targetCI<=eggCI||!solverEggDamageAction(combo[targetCI]))return false;
if(!chars)return true;
const who=actorAt(chars,assign,targetCI);
if((who===actorAt(chars,assign,eggCI))!==(egg.id===SKILL_ID.ためる))return false;
for(let ci=eggCI+1;ci<targetCI;ci++)if(actorAt(chars,assign,ci)===who&&!solverEggPass(combo[ci]))return false;
return true;
}
function solverEquipChoices(id,hexId,block){
const sk=lookupSkill(id),opts=[],field=[hexId,...(_solverFieldHexes||[])],add=(equip,note)=>opts.push({equip,note});
if(sk&&!sk.dmg&&!sk.fixedDmg)for(const hex of field){
const mon=hex&&!(solverFieldMetal&&isMetalHex(hex))&&MONSTER_DB[hex];
if(!mon||mon.s[4]>0&&block)continue;
const fit=equip=>{if(solverWeaponCompatible(sk,equip)&&solverTypeMul(sk,equip,mon,true)>1)add(equip,'('+equip+')');};
let generic;
for(const jp in WEAPON_META){const wm=WEAPON_META[jp],cat=WEAPON_CAT_META[wm.cat];if(wm.generic&&cat&&mon.t in(cat.wmul||{}))generic=jp;}
if(generic)fit(generic);
for(const equip in WEAPON_META)if(weaponMetaValue(equip,'wmul')&&WEAPON_META[equip].wmul[mon.t])fit(equip);
}
if(sk&&sk.blk===1&&sk.antiBlk!==false&&solverFieldBlock(field)>0)for(const equip in WEAPON_META)if(weaponMetaValue(equip,'antiBlk')&&solverWeaponCompatible(sk,equip))add(equip,WEAPON_META[equip].note);
if(sk&&sk.blk===1&&solverFieldMetal&&Object.keys(WEAPON_META).some(equip=>solverWeaponAddsPlus1(sk,equip))&&field.some(hex=>hex&&isMetalHex(hex))){
if(SolverActionGate.targetKind(sk)!=='S'){
for(const equip in WEAPON_META)if(weaponMetaValue(equip,'metal')&&!(METAL_ONLY_WEAPONS.has(equip)&&opts.some(o=>METAL_ONLY_WEAPONS.has(o.equip)))&&solverWeaponCompatible(sk,equip))add(equip,WEAPON_META[equip].note);
}else if(!isMetalHex(hexId))for(const row of METAL_PADDING)if(row[5]===sk.id&&weaponMetaValue(row[3],'metal'))add(row[3],row[4]);
}
const seen=new Set();
return opts.filter(o=>{if(seen.has(o.equip))return false;seen.add(o.equip);const w=WEAPON_META[o.equip];return!(w.generic&&w.cat===sk.weapon);});
}
for(const skill of SKILL_DB){
const d=skill.dmg,key=d&&d.st,reads=key&&key.includes('+')&&DMG_STAT[key]&&DMG_STAT[key][0];
if(d)d.rises=!d.m||d.m===d.b||(d.m>d.b&&d.hi>d.lo&&!!DMG_STAT[key]);
if(reads&&!_solverStatDomains.has(key))_solverStatDomains.set(key,{key,min:reads.reduce((n,field)=>n+_solverStatDomains.get(field).min,0),max:reads.length*999,sum:reads});
}
function actionAtUnstable(action,minDmg,maxDmg){
if(!action)return false;
if(minDmg!==0||maxDmg!==0)return action.at>0&&!(minDmg>0)&&maxDmg>0;
const sk=lookupSkill(action.id);
if(!sk)return true;
if(isSolverNonDamageRemoval(action)||SolverActionGate.ally.includes(SolverActionGate.targetKind(sk)))return false;
return!Number.isFinite(sk.miss)||sk.miss!==action.at;
}
function solverEarlyStopStructureOK(combo){const i=combo.findIndex(v=>v.earlyKill);return i<0||i===combo.length-1;}
function solverRandomLast(v){return v.at>0&&!isSolverNonDamageRemoval(v)&&isSolverRandomTargetSkill(lookupSkill(v.id));}
function solverMetalExecutionsLast(combo,slots){
if(slots){let before=0;for(let i=0;i<slots.length;i++)if(!isMetalExecutionAction(combo[slots[i]]))before|=1<<i;return before;}
return[...combo.filter(v=>!isMetalExecutionAction(v)),...combo.filter(isMetalExecutionAction)];
}
function solverMetalCompanionCount(hexes=_solverFieldHexes,counts=_solverGroupCounts){
let n=0;
if(hexes&&counts)for(let i=1;i<hexes.length;i++)if(counts[i]>0&&isMetalHex(hexes[i]))n+=counts[i];
return n;
}
function expandSolverCombos(monCount,fieldShape){
const{groupCounts=_solverGroupCounts,fieldTotal=_solverFieldTotal,maxMonCount=monCount}=fieldShape||{};
const fieldHexes=_solverFieldHexes||[],activeHexes=fieldHexes.filter((hex,gi)=>!groupCounts||groupCounts[gi]>0),variants=[],late=[];
for(const entry of SOLVER_ENTRIES){
const sk=lookupSkill(entry.id);
if(!sk)continue;
const first=sk.at[0],diff=sk.at[1],en=sk.en;
const unknownZero=solverElementMayZero(sk);
if(unknownZero&&!(sk.target==='G'&&groupCounts)&&activeHexes.length&&activeHexes.every(hex=>solverTargetImmuneToElement(sk.el,hex)))continue;
const out=monCount>1&&isSolverRandomTargetSkill(sk)?late:variants;
if(sk.id===SKILL_ID['攻撃(全体)']&&maxMonCount<=1)continue;
if(sk.target==='A'||sk.target==='G'){
const groups=sk.target==='G'&&groupCounts;
for(let gi=0;gi<(groups?groups.length:1);gi++){
if(groups&&(!(groups[gi]>0)||unknownZero&&solverTargetImmuneToElement(sk.el,fieldHexes[gi])))continue;
const start=!groups&&diff!==0&&sk.id===SKILL_ID['攻撃(全体)']?2:1;
const end=diff===0?1:groups?groups[gi]:typeof fieldTotal==='number'&&fieldTotal>0?fieldTotal:monCount;
for(let count=start;count<=end;count++){
const action={id:sk.id,jp:entry.jp||sk.jp,en,at:diff===0?first:solverATForCount(first,diff,count),equip:'',note:'',hits:0};
if(diff!==0)action.aoeK=count;
if(groups)action.tgtGroup=gi;
variants.push(action);
}
}
continue;
}
const hitBased=isHitBased(sk),hits=hitBased?getHits(sk,false):(sk.hit||1);
const base={id:sk.id,jp:entry.jp||sk.jp,en,equip:entry.needle?sk.equip:'',note:entry.needle?WEAPON_META[sk.equip].note:'',needle:entry.needle,needDeath0:entry.needle&&WEAPON_META[sk.equip].needDeath0};
if(hitBased)out.push(...buildSolverExactHitVariants(base,first,diff,hits));
else variants.push(Object.assign({},base,{at:solverATForCount(first,diff,hits),hits:0}));
if(hitBased)for(const equip in WEAPON_META){
if(!weaponMetaValue(equip,'falcon')||!solverWeaponCompatible(sk,equip))continue;
const extraHits=getEquipHitCount(sk,equip);
if(extraHits<=hits)continue;
out.push(...buildSolverExactHitVariants({id:sk.id,jp:entry.jp||sk.jp,en,equip,note:WEAPON_META[equip].note,...(WEAPON_META[equip].needDeath0?{needDeath0:true}:{})},first,diff,extraHits,hits+1));
}
}
if(solverFieldMetal&&!isMetalHex((_solverFieldHexes||[])[0])&&solverMetalCompanionCount()>0)variants.unshift(ACT_ISSEN);
return variants.concat(fieldShape&&fieldShape.plain?[]:late).filter(v=>!(v.earlyKill&&solverBasicSkillForAT(v.at)));
}
function solverMetalCompanionGated(monGroups,monId,chars,summary){
const groups=monGroups||[];
if(!isMetalHex(monId))return solverMetalCompanionCount(groups.map(g=>g.hex),groups.map(g=>g.count))>0;
return(summary||solverBattleSummary(groups,monId,maxCharLv(chars))).metalFallback;
}
function solverMetalPadForms(excl,allowEgg){
return METAL_PADDING.map(([jp,en,at,eq,note,id])=>{
const sk=lookupSkill(id),hits=getEquipHitCount(sk,eq);
return{id:sk.id,jp,en,at,equip:eq,note,hits,mdmg:eq==='miss'||!sk?0:metalChipPerHit(sk,eq).max*hits};
})
.filter(p=>!solverRandomLast(p)&&(p.equip==='miss'||p.at===0||p.mdmg>0))
.filter(p=>allowEgg||p.id!==SKILL_ID.おうえん)
.filter(p=>!excl||!excl.has(p.id))
.sort(solverOrder.at);
}
function solverMetalSupportPads(monGroups,nonMetalSups,effDeath,chars){
const{reaches,excludedPads,excludedPadsAfterMercy}=solverMetalPadBounds(nonMetalSups,effDeath,chars);
const live=monGroups.map((g,gi)=>g.count>0&&g.hex&&!isMetalHex(g.hex)&&MONSTER_DB[g.hex]?gi:-1).filter(gi=>gi>=0);
const supPads=[];supPads.soft=[];
for(const row of METAL_PADDING){
const sk=lookupSkill(row[5]);
if(row[3]!=='miss'||!sk||sk.target!=='S'||sk.ev!==0||!(sk.el>0)||!(sk.at[0]>0)||sk.at[0]===sk.miss)continue;
for(const gi of live){
const hex=monGroups[gi].hex;
if(solverTargetImmuneToElement(sk.el,hex)||reaches(sk,hex,'',true))continue;
(reaches(sk,hex,'')?supPads.soft:supPads).push({id:sk.id,jp:row[0],en:row[1],at:sk.at[0],equip:'',note:'👉',hits:1,mdmg:0,tgtGroup:gi,supTarget:true});
}
}
supPads.sort(solverOrder.at);supPads.soft.sort(solverOrder.at);
return{excludedPads,excludedPadsAfterMercy,supPads};
}
function solverMetalSupOK(combo,metals){
let n=0;
for(const v of combo)if(isMetalExecutionAction(v))n++;
return n===metals;
}
function metalExecuteInst(inst){
inst.hp=0;
if('hpLow'in inst)inst.hpLow=0;
inst.alive=false;
return inst.groupIdx===0;
}
function orderSolverEntries(args){
const{useStats,metalFallback,planType,filtered,stop,bat,hexId,_offTargets:targets}=args;
if(!args.layers){
args.layers=solverResultLayers(filtered,planType,metalFallback);
args.selected=new Set();
args.kept=[];
args.pending=[];
args.total=groupTotal(targets);args.multi=args.total>1;
args.compare=solverOrder.result(hexId,useStats?args.chars:null,args.multi);
filtered.length=0;
if(args.layers.length)window._solverFallback=args.layers.every(rows=>rows.every(e=>e.fallback));
if(stop&&stop.on&&args.layers.length)return true;
}
const{layers,selected,kept,pending,multi}=args,mon=MONSTER_DB[hexId];
while(layers.length||args.levels){
if(!args.levels){
const rows=layers.pop(),full=selected.size===SOLVER_SHOW_MAX;
let alternatives=false;
for(const e of rows){
const[plan,skillKey,fixedForm]=solverPlanIdentityKey(e.combo);
e.planKey=plan+'|'+(e.fallbackKind||'');
e.skillKey=skillKey;e.fixedForm=fixedForm;
if(!alternatives&&(!full||selected.has(e.planKey))&&e.combo.some(solverBasicSkillOf))alternatives=true;
}
if(rows.length>1&&alternatives&&mon&&!(solverFieldMetal&&isMetalHex(hexId)))solverRivalIndex(rows,useStats,bat,args.total,args.onlyMain);
if(full)solverKeep(rows,e=>selected.has(e.planKey));
args.levels=solverFinisherLevels(rows,hexId,useStats?args.chars:null,multi);
}
while(args.levels.length){
const rows=args.levels[args.levels.length-1],full=selected.size===SOLVER_SHOW_MAX;
if(!args.rivals)args.rivals=solverRivalQueue(rows,pending,selected,full);
if(pending.length){
solverKeep(pending,e=>finalizeSolverConditionProof(e,targets,hexId,bat,true));
if(pending.length)return true;
}
for(const list of args.rivals){
const preferred=new Map();
for(const x of list){
const{e,ci,basic,sk}=x,proof=useStats?e.battleProof:e.conditionProof;
if(!proof.actionResults||!proof.actionResults.some(r=>r.ci===ci&&r.kind==='damage'&&r.targets.some(t=>t.groupIdx===0&&t.outcome==='ko')))continue;
const key=x.key=JSON.stringify([proof.eggTargets,proof.roundCost,proof.actionResults.map(row=>[row.ci,row.targets.map(t=>t.index)])]);
const mul=basic?Infinity:(sk.el?mon.s[sk.el]:100)*solverTypeMul(sk,e.combo[ci].equip,mon),prior=preferred.get(key);
if(!prior||mul>prior.mul||mul===prior.mul&&sk.id<prior.id)preferred.set(key,{id:sk.id,mul});
}
for(const x of list)if(x.key&&!x.basic&&preferred.get(x.key).id!==x.sk.id)x.e.replaced=true;
list.length=0;
}
if(args.rivals.length){
args.rivals.length=0;
solverKeep(rows,e=>!e.replaced);
}
if(!full&&!rows.ranked&&rows.length+selected.size>SOLVER_SHOW_MAX&&solverOrderingBounds(rows,selected,pending,useStats,multi,targets))continue;
if(rows.ranked)rows.sort(args.compare);
solverKeep(rows,e=>{
if(selected.size===SOLVER_SHOW_MAX)return selected.has(e.planKey);
selected.add(e.planKey);
return true;
});
if(rows.length)kept.push(rows);
args.rivals=null;
args.levels.pop();
}
args.levels=null;
}
if(!args.shown){
if(!useStats)for(const rows of kept)for(const e of rows)if(e.conditionState)pending.push(e);
args.shown=true;
}
if(pending.length){
solverKeep(pending,e=>finalizeSolverConditionProof(e,targets,hexId,bat));
if(pending.length)return true;
}
const groups=new Map();
for(const rows of kept){
if(rows.length>1&&!rows.ranked)rows.sort(args.compare);
for(const e of rows)solverMapEntry(groups,e.planKey,()=>[]).push(e);
}
for(const head of mergeSolverPlanVariants(groups,hexId))filtered.push(head);
return false;
}
function solverResumeFirst(pending,floor){
for(const job of pending){
if(floor&&floor(job.combo)>=1)continue;
const proof=job.resume();
if(proof)return{combo:job.combo,best:proof};
}
return null;
}
function findBestAssignment(combo,search,tensionMul=1,fourceEls=null,field){
const goldOnly=solverGoldFound();
const row=solverAssignmentResult(combo,search,tensionMul,fourceEls,field,goldOnly);
if(!row)return solverNoAssignment(search);
if(row.best&&(!goldOnly||row.best.rating==='gold'))return row.best;
if(row.resume&&!goldOnly&&solverOrangeOpen()){
const best=row.resume();
if(best)return best;
}
const noProof=solverNoAssignment(search);
return row.resume&&!goldOnly?{...noProof,resume:row.resume}:noProof;
}
function findBestOrderedAssignment(combo,search,tensionMul=1,fourceEls=null,floor=null,visit=null){
const metal=solverFieldMetal&&isMetalHex(search.hexId);
const work=!visit&&{};
const result=permuteComboSlots(combo,search,tensionMul,fourceEls,visit,metal,work,!visit&&((nc,prev,field)=>{
if(!metal&&!work.originalOrder&&nc.every((v,i)=>v===combo[i]))nc=work.originalOrder=combo;
const best=findBestAssignment(nc,search,metal?1:tensionMul,metal?null:fourceEls,field);
if(best.resume&&(!floor||floor(nc)<2))(work.pending||(work.pending=[])).push({combo:nc,resume:best.resume});
return!best.rating||floor&&getRankOrderValue(best.rating)<=floor(nc)||prev&&getRankOrderValue(best.rating)<=getRankOrderValue(prev.best.rating)?prev:{combo:nc,best,done:best.rating==='gold'};
}));
if(visit||result&&(metal||result.impossible))return result;
if(result)return{combo:result.combo,best:result.best};
const{originalOrder,pending}=work;
const best=metal?null:findBestAssignment(originalOrder||combo,search,tensionMul,fourceEls);
if(!pending)return metal?null:{combo,best};
return{combo,best:best||{rating:null},pending,resume:()=>solverResumeFirst(pending,floor)};
}
function solverBoostCombos(combo,context,req,baseRank,add){
const{multiPlayer,mon,hexId,isMetal,canFilter,monGroups,assignmentSearch,filtered,singleNonMetal,useStats,planType,fource,preferredFourceEls}=context;
const twoRounds=combo.length>SOLVER_ROUND_SIZE;
if(mon&&(!isMetal||combo.some(v=>v.metalFirst))&&(combo.length<SOLVER_ROUND_SIZE||twoRounds&&combo.length<SOLVER_MAX_ACTIONS)&&!combo.some(v=>v.at>0&&_actionPri(v)>0)){
const withFource=(canFilter||singleNonMetal)&&fource&&combo.some(v=>solverEggCanBenefit(v,monGroups,null,1));
const eggOnly=(isMetal||planType!=='kill_mercy_clear')&&combo.some(v=>solverEggCanBenefit(v,monGroups));
const eggTiers=withFource||eggOnly?makeEggOnPrefix(null,combo,-1,twoRounds?SOLVER_MAX_ACTIONS:SOLVER_ROUND_SIZE,multiPlayer):[];
for(const buff of withFource?[null,fource]:[null]){
if(!buff&&!eggOnly)continue;
for(const tier of buff?[{eggs:0,mul:1},...eggTiers]:eggTiers){
if(buff&&combo.length+tier.eggs>=SOLVER_ROUND_SIZE)break;
const bare=solverBoostOrder(combo,hexId,tier,buff,req,canFilter,singleNonMetal);
if(!bare)continue;
for(const placed of buff?[[...makeEggOnPrefix(tier.eggs),makeSolverAction(buff),...bare]]:makeEggOnPrefix(tier.eggs,bare,isMetal?solverMercyIndex(bare):-1)){
const boosted=sortComboByPriority(placed);
if(useStats){
let order=findBestOrderedAssignment(boosted,assignmentSearch,tier.mul,buff?preferredFourceEls:null);
if(!order){
const best=findBestAssignment(boosted,assignmentSearch);
order={combo:boosted,best,...(best.resume?{resume:solverResumeAssignment(boosted,best)}:{})};
}
const best=order.best;
if(order.resume||getRankOrderValue(best.rating)>=Math.max(1,baseRank))
add({combo:order.combo,kill:best.rating,
eggAssign:best.eggAssign,assign:best.assign,battleProof:best.battleProof},order.resume,order.pending);
}else{
filtered.push({combo:boosted,kill:null});
}
}
}
}
}
}
function solverMercyPlacements(combo,walk,round,one){
const initial=round!==undefined,targets=!initial&&walk&&walk.killTargets;
if(!initial&&(!walk||walk.postAlive<=0||targets&&targets[0]&&targets[0].death>0))return[];
const old=solverMercyIndex(combo,initial?null:walk);
if(!initial&&old<0)return[];
const c=initial?combo:combo.filter(v=>v.id!==SKILL_ID.みのがす);
if(!initial)round=old<SOLVER_ROUND_SIZE?1:2;
const metalFirst=initial&&c.some(v=>v.metalFirst);
let canonical=round===2?SOLVER_ROUND_SIZE:c[0]&&c[0].supTarget?1:0;
if(metalFirst){canonical=0;while(canonical<c.length&&isMetalExecutionAction(c[canonical]))canonical++;}
const out=[];
if(c.length<SOLVER_MAX_ACTIONS&&(!initial||old<0)){
const execution=c.findIndex(v=>solverFieldMetal&&isMetalExecutionAction(v)||v.id===SKILL_ID.ザラキーマ);
let lo=round===2&&!metalFirst?SOLVER_ROUND_SIZE:0;
if(targets)for(let i=0;i<c.length;i++){
const group=c[i].tgtGroup;
if(group===undefined)continue;
if(!targets[group])return out;
if(walk.mercyCertain&&walk.mercyCertain[group])lo=Math.max(lo,i+1);
}
const hi=Math.min(c.length-1,round===2||metalFirst?SOLVER_MAX_ACTIONS-1:SOLVER_ROUND_SIZE-1,!metalFirst&&execution>=0?execution:c.length-1);
for(let i=lo-1;i<=(metalFirst?lo-1:hi);i++){
const slot=i<lo?canonical:i;
if(i>=lo&&slot===canonical||slot<lo||slot>hi||!initial&&slot===old)continue;
const trial=solverInsertMercy(c,slot);
if(!priOrderOK(trial)||targets&&!solverCandidateStructureOK(trial,walk))continue;
out.push(trial);
if(initial||one)break;
}
}
if(!initial)return out;
if(!out.length)out.push(solverInsertMercy(c,canonical));
return solverCandidateStructureOK(out[0],walk)?out:solverMercyPlacements(out[0],walk,undefined,true);
}
function solveSolverConditionBounds(combo,targets,hexId,bat,proof,tensionMul,fourceEls,accept,defer){
const vars=proof.vars||solverConditionVariables(combo,proof.assign,targets,proof.regions?undefined:proof.pathSig);
const seek=proof.seek,below=!!_solverGoldState&&_solverGoldState.below&&(seek?seek.goldOnly:proof.rating==='gold')&&vars.map(v=>v.prio);
const verify=seek?null:(values,record)=>{
const party=cloneSolverConditionParty(proof.party,vars,values,true);
const p=verifySolverConditionParty(combo,targets,hexId,bat,party,proof.assign,tensionMul,fourceEls,proof.eggAssign,false,{accept,kind:proof.fallbackKind,record},undefined,proof.eggTargets);
return p&&p.rating===proof.rating&&p.fallbackKind===proof.fallbackKind?p:null;
};
return solverSearchConditionRegions(combo,targets,hexId,bat,proof,tensionMul,fourceEls,accept,defer,vars,seek,below,verify);
}
function solverMapEntry(store,key,make){let value=store.get(key);if(value===undefined)store.set(key,value=make?make():new Map());return value;}
function solverKeep(list,ok){let next=0;for(const v of list)if(ok(v))list[next++]=v;list.length=next;}
function solverIndicesOf(list,pred){const out=[];list.forEach((v,i)=>{if(pred(v,i))out.push(i);});return out;}
function binarySearchTrue(lo,hi,pred,mode){
if(mode==='min'){while(lo<hi){const m=(lo+hi)>>1;if(pred(m))hi=m;else lo=m+1;}return lo;}
let cap=lo-1;
while(lo<=hi){const m=(lo+hi)>>1;if(pred(m)){cap=m;lo=m+1;}else hi=m-1;}
return cap;
}
function solverReceiveBatch(progress,batch){
const{remaining,required,parts,reports}=progress;
reports.push(batch.report);
for(const[id,chunk]of batch.chunks){
if(remaining[id]<0)continue;
solverMapEntry(parts,id,()=>[]).push(chunk);
const room=remaining[id];
remaining[id]-=chunk.length;
if(required[id]&&room>0&&remaining[id]<=0)progress.open--;
}
return!progress.open;
}
let solverFast=false;
function solverStatMin(key,equip,prio){
if(key.startsWith('atk@'))return solverStatMin('atk',key.slice(4),prio);
const domain=_solverStatDomains.get(key),w=key==='atk'&&WEAPON_META[equip],str=key==='atk'&&(prio?solverStatMin('str',0,prio):_solverStatDomains.get('str').min);
let floor=domain.min;
if(prio){
const read=()=>domain.sum?domain.sum.reduce((n,k)=>n+solverStatMin(k,0,true),0):key==='atk'?domain.min+str-_solverStatDomains.get('str').min:Math.min(...VOC_STATS.slice(0,12).map(v=>v.s[domain.preset]));
floor=solverFast?solverPriorityMin(domain,read):read();
}
return w&&!w.generic&&w.a>=0?Math.max(floor,Math.min(999,str+w.a)):floor;
}
const MIN_STATS=Object.fromEntries(SOLVER_STAT_KEYS.map(key=>[key,solverStatMin(key)]));
function solverOnceId(v){
const sk=lookupSkill(v.id);
return sk&&sk.hiden?sk.id:undefined;
}
function solverOnceMap(variants){
if(solverMultiPlayerEnabled())return null;
return solverFast?solverOnceIndex(variants):variants.some(v=>solverOnceId(v)!==undefined)?variants:null;
}
function solverOnceClash(once,v,list){
if(!once)return 0;
const id=solverFast?once.get(v):solverOnceId(v);
let n=0;
if(id!==undefined)for(const u of list)if((solverFast?once.get(u):solverOnceId(u))===id)n++;
return n;
}
function solverSlotRules(combo){
return{combo,locks:combo.map(getSkillClassLock),pri:combo.map(_actionPri)};
}
function solverElementMayZero(sk){
const check=()=>sk.el>=5&&sk.el<=11&&!sk.fixedDmg&&!Number.isFinite(sk.miss)&&(!!sk.dmg||!Object.keys(WEAPON_META).some(eq=>solverWeaponCompatible(sk,eq)&&(weaponMetaValue(eq,'fixedDmg')||actionPlus1(sk,eq))));
return solverFast?solverMapEntry(solverElementZeroCache,sk,check):check();
}
function solverDefaultEquip(sk){
return solverFast?solverCachedDefaultEquip(sk):solverCompatibleDefault(sk);
}
const SOLVER_STEP_FATES=[{fullHits:true},{fullHits:true,uncertain:true},{fullHits:true,dead:true,damage:Infinity},{fullHits:true,dead:true,damage:-Infinity},{}];
function solverVariantKey(v,equip){
const sk=lookupSkill(v.id),weapon=equip===undefined?v.equip||'':equip;
return[sk?sk.id:v.id,v.at||0,weapon,SolverActionGate.hits(v),v.earlyKill?1:0,v.aoeK!==undefined?v.aoeK:'',v.tgtGroup!==undefined?v.tgtGroup:'',v.needle?1:0,v.needDeath0?1:0,v.supTarget?1:0,v.metalFirst?1:0,v.priSwap?1:0].join('\x1f');
}
function solverVariantId(v,intern=true,equip){
return solverFast?solverSavedVariant(v,intern,equip):solverVariantKey(v,equip);
}
function solverComboActionSignature(combo,intern=false){
let sig='';
for(let i=0;combo&&i<combo.length;i++){
if(i)sig+='\x1e';
sig+=solverVariantId(combo[i],intern);
}
return sig;
}
function solverComboFacts(combo,forms,withSlots=true){
let facts=solverFast&&forms&&forms.get(combo);
if(!facts){
facts={sig:solverComboActionSignature(combo,true)};
if(solverFast&&forms)forms.set(combo,facts);
}
if(withSlots&&!facts.slots)facts.slots=solverIndicesOf(combo,v=>{const w=WEAPON_META[v.equip];return!!w&&!w.generic;});
return facts;
}
function solverGenericCounterpartKeys(combo,{sig,slots},results,goldOnly){
const parts=results?null:[];
let start=0,ci=0;
for(const slot of slots){
const v=combo[slot];
if(results&&weaponMetaValue(v.equip,'pri'))continue;
let ids=solverFast&&solverCounterpartIds.get(v);
if(!ids){
const sk=lookupSkill(v.id),choices=()=>['',...Object.keys(WEAPON_META).filter(eq=>WEAPON_META[eq].generic&&solverWeaponCompatible(sk,eq))];
const eqs=solverFast?solverMapEntry(solverGenericEquips,sk,choices):choices();
ids=eqs.map(eq=>solverVariantId(v,true,eq));
if(solverFast)solverCounterpartIds.set(v,ids);
}
for(;ci<slot;ci++)start=sig.indexOf('\x1e',start)+1;
const end=sig.indexOf('\x1e',start),prefix=sig.slice(0,start),suffix=end<0?'':sig.slice(end),keys=parts&&[];
for(const id of ids){
const key=prefix+id+suffix;
if(keys)keys.push(key);
else{
const row=results.get(key);
const before=typeof row==='number'?row%16-1:row&&(!row.best||goldOnly&&row.best.rating==='orange')?row.last:Infinity;
if(before<slot)return before;
}
}
if(keys)parts.push(keys);
}
return parts||Infinity;
}
const solverSortedSignature=s=>s.split('\x1e').sort().join('\x1e');
function solverGenericSwapKey({assignmentSearch,T,genericSwapOf},combo){
let key=solverFast&&genericSwapOf.get(combo);
if(!key){
const origin=combo.swapOrigin||combo;
const facts=solverComboFacts(origin,assignmentSearch.forms),sig=facts.sig,parts=solverGenericCounterpartKeys(origin,facts);
key=T===1?{key:solverSortedSignature(sig),parts:parts.map(keys=>keys.map(solverSortedSignature))}:{key:sig,parts};
if(solverFast)genericSwapOf.set(combo,key);
}
return key;
}
function solverGenericSwapRank(swap,ranks,rank,best,byCombo,combo){
if(best===undefined){
best=swap.parts.length?0:-1;
scan:for(const keys of swap.parts)for(const key of keys){
best=Math.max(best,ranks.get(key)||0);
if(best===2)break scan;
}
}
if(rank!==undefined&&(best>0||rank>0))ranks.set(swap.key,Math.max(ranks.get(swap.key)||0,best,rank));
if(solverFast&&byCombo)byCombo.set(combo,swap);
return best;
}
function solverSkillHitRange(skill,stats,monId,fourceEls,plus1Eff,equip,n,prev){
let result=null;
const mon=MONSTER_DB[monId],d=skill.dmg,weapon=equip||solverDefaultEquip(skill),w=SOLVER_WEAPON_INFO[weapon];
let lo,hi;
if(!mon||(!skill.fixedDmg&&!d&&(!w||!w.ready))){}
else if(skill.fixedDmg)lo=hi=skill.fixedDmg;
else if(d){lo=solverDamageInput(skill,stats);hi=lo+d.s;lo-=d.s;}
else if(w.fixedDmg)result={min:w.fixedDmg,max:w.fixedDmg,pre:null,plus1Eff:0};
else{
const given=stats?(stats['atk@'+weapon]!==undefined?stats['atk@'+weapon]:stats.atk):undefined;
const atk=given!==undefined?(Number.isInteger(given)&&given>=solverStatMin('atk',weapon)&&given<=999?given:null):deriveSolverAtk(stats&&stats.str,weapon,stats&&stats.atkOverride,skill);
if(atk!==null){const r=atkDecay(skill,calcPhysicalDamageRange(atk,mon.s[2],skill.mul),n);lo=r.min;hi=r.max;}
}
if(lo!==undefined){
const typeMul=solverTypeMul(skill,equip,mon);
if(typeMul!==1){lo=Math.floor(lo*typeMul);hi=Math.floor(hi*typeMul);}
if(solverFast&&solverSameHitRange(prev,lo,hi))return prev;
const pre=skill.fixedDmg?null:{min:lo,max:hi};
lo=applyElementAndFource(lo,skill,monId,fourceEls);hi=applyElementAndFource(hi,skill,monId,fourceEls);
if(!(lo>0&&METAL_ONLY_WEAPONS.has(equip)&&!(solverFieldMetal&&isMetalHex(monId))))result={min:lo+plus1Eff,max:hi+plus1Eff,pre,plus1Eff:plus1Eff||0};
}
return result;
}
function buildSolverEggAssignments(combo,options={},accept){
const{assign,chars,forcedAssign,eggTargets,eggCIs=solverIndicesOf(combo,solverEggSource)}=options;
if(!eggCIs.length)return accept?accept(forcedAssign||null):[{eggAssign:forcedAssign||null,eggTargets:{}}];
const dmgCIs=options.dmgCIs||(combo.some(v=>v.metalFirst)?[combo.length-1]:solverIndicesOf(combo,v=>solverEggDamageAction(v)));
const forced=forcedAssign!==undefined,keys=forced&&forcedAssign&&Object.keys(forcedAssign);
if(forced&&(!keys||keys.some(ci=>!dmgCIs.includes(+ci)||!TENSION.some(t=>t.mul===forcedAssign[ci]))))return accept?false:[];
const reach=eggCIs.map(egg=>dmgCIs.filter(ci=>(!eggTargets||eggTargets[egg]===undefined||eggTargets[egg]===ci)&&solverEggCanReach(combo,egg,ci,assign,chars)));
const results=[],counts={},targets={},seen=solverFast&&eggCIs.length>1&&new Set();
const recurse=idx=>{
if(solverFast&&seen&&solverEggRepeated(seen,idx,dmgCIs,counts))return false;
if(idx===eggCIs.length){
const eggAssign={};
for(const ci in counts)eggAssign[ci]=getTensionTier(counts[ci]).mul;
if(forced&&(keys.length!==Object.keys(eggAssign).length||keys.some(ci=>eggAssign[ci]!==forcedAssign[ci])))return false;
if(accept)return accept(eggAssign);
if(!solverFast&&eggCIs.length>1&&results.some(row=>dmgCIs.every(ci=>eggCIs.reduce((n,i)=>n+(row.eggTargets[i]===ci),0)===(counts[ci]||0))))return false;
results.push({eggAssign,eggTargets:{...targets}});
return forced;
}
const egg=eggCIs[idx];
for(const ci of reach[idx]){
const count=(counts[ci]||0)+1;
if(forced&&getTensionTier(count).mul>(forcedAssign[ci]||1))continue;
counts[ci]=count;targets[egg]=ci;
if(recurse(idx+1))return true;
if(--counts[ci]===0)delete counts[ci];
delete targets[egg];
}
return false;
};
const found=recurse(0);
if(accept)return found;
if(results.length>1){
const compare=solverOrder.egg(dmgCIs[dmgCIs.length-1],dmgCIs);
results.sort((a,b)=>compare(a.eggAssign,b.eggAssign));
}
return results;
}
function solverWeaponPurposeOK(action,sk,targets,tables,assign,ci,requirements,sd,on){
const eq=action.equip,fixed=weaponMetaValue(eq,'fixedDmg'),effect=sk&&!fixed?actionPlus1(sk,eq):0;
const basic=!eq||eq==='miss'||weaponMetaValue(eq,'falcon')||fixed;
if(basic&&!(effect&&sk.metal))return true;
let key;
if(sd){
if(solverFast){
key=solverWeaponMemo(sd,targets,on,requirements);
if(typeof key!=='string')return key;
}
if(effect){const table=tables;tables=targets.map((t,i)=>table(sd,i,on));}
}
const plusTerms=effect&&requirements?[]:null,seen=plusTerms&&new Set();
let plusNeeded=false,metalNeeded=false,valid,requiresPlus=!!(effect&&sk.metal);
if(effect){
for(let i=0;i<targets.length;i++){
const t=targets[i];
if(solverFieldMetal&&isMetalHex(t.hex)){plusNeeded=true;metalNeeded=true;break;}
const row=tables&&tables[i][t.hex],hit=row&&row.hit;
if(!hit||!(hit.plus1Eff>0))continue;
if(hit.min>0&&hit.min<=hit.plus1Eff)plusNeeded=true;
if(requirements&&!seen.has(row)){seen.add(row);plusTerms.push({hex:t.hex,order:i+1,part:'hitmin',op:'le',rhs:hit.plus1Eff});}
else if(!requirements&&plusNeeded)break;
}
if(requiresPlus&&!plusNeeded)return false;
}
if(METAL_ONLY_WEAPONS.has(eq)){
valid=plusNeeded&&targets.length>0&&targets.every((t,i)=>solverFieldMetal&&isMetalHex(t.hex)||(tables&&tables[i][t.hex]&&tables[i][t.hex].hit));
requiresPlus=true;
}
else if(basic)valid=true;
else{
if(action.priSwap||weaponMetaValue(eq,'pri')&&!(sk&&sk.pri)){
const moved=!!assign&&solverUseStatsEnabled()&&!(_solverFieldHexes&&solverFieldMetal)&&solverOutrunsLater(assign,ci);
if(action.priSwap||moved)valid=moved;
}
if(valid===undefined){
if(sk&&sk.blk!==0&&solverActionAntiBlock(action)&&targets.some(t=>MONSTER_DB[t.hex].s[4]>0))valid=true;
else if(targets.some(t=>!(solverFieldMetal&&isMetalHex(t.hex))&&solverTypeMul(sk,eq,MONSTER_DB[t.hex],true)>1))valid=true;
else{valid=solverWeaponAddsPlus1(sk,eq)&&!(solverFieldMetal&&isMetalExecutionAction(action))&&plusNeeded;requiresPlus=true;}
}
}
const terms=valid&&requiresPlus&&!metalNeeded&&plusTerms;
if(terms)requirements.push(terms);
if(solverFast&&sd)solverWeaponMemo(sd,targets,on,requirements,key,valid,terms);
return valid;
}
function calcSkillDamage(skill,stats,monId,fourceEls,plus1Eff,equip,n){
if(fourceEls)fourceEls=getFourceEls(skill,fourceEls,true);
return solverFast?solverCachedHitRange(skill,stats,monId,fourceEls,plus1Eff,equip,n):solverSkillHitRange(skill,stats,monId,fourceEls,plus1Eff,equip,n);
}
function solverActionDamageOrders(action,sk,hits,actor,hexes,total,fEls){
if(fEls)fEls=getFourceEls(sk,fEls,true);
const last=atkDecay(sk)?Math.min(total,5):1;
return solverFast&&_solverGoldState?solverCachedDamageOrders(action,sk,hits,actor,hexes,last,fEls):buildSolverDamageOrders(action,sk,hits,actor,hexes,last,fEls);
}
function buildSimInstances(targets,details=false){
const fields=solverFast&&_solverGoldState&&solverFieldIndex('simFields');
let field=fields&&fields.get(targets);
if(!field){
const instances=solverInitialInstances(targets,solverFieldMetal);
if(!fields&&!details)return instances;
field={instances,metalMainBattle:instances.some(t=>t.groupIdx===0&&t.metal),uniqueHexes:[...new Set(targets.map(t=>t.hex))]};
if(fields)fields.set(targets,field);
}
return details?field:field.instances;
}
function solverReplayOrders(skillDmg,combo,uniqueHexes,total,fEls,evaluation,assign){
const field=solverFast&&evaluation&&evaluation.field;
for(let ci=skillDmg.length-1,positional=false;ci>=0;ci--){
const sd=skillDmg[ci];
if(field)sd.orders=field.path[ci][assign[ci]].orders;
sd.positional=positional;sd.decay=!!atkDecay(sd.sk);positional=positional||sd.decay;
}
return(ci,sd=skillDmg[ci])=>(solverFast&&sd.orders)||(sd.orders=solverActionDamageOrders(combo[ci],sd.sk,sd.hits,sd.actor,uniqueHexes,total,fEls));
}
function solverReplayDamage(sd,hex,row,els,mul,lv){
if(solverFast&&mul===1&&row&&row.total)return row.total;
const hit=solverActionDamage(sd.sk,hex,els,row&&row.hit||{min:0,max:0},sd.hits,mul,lv);
if(solverFast&&mul===1&&row)row.total=hit;
return hit;
}
function solverReplaySignature(run,combo,instances,inlineFource,skillDmg){
const keys=[],ends=[],tape=run.tape,top=[],bottom=[];
for(let ci=0,p=0;ci<combo.length;ci++){
const v=combo[ci],egg=solverEggSource(v),mercy=v.id===SKILL_ID.みのがす;
if(egg||inlineFource&&v.id===inlineFource.id){
const code=ci+(egg?':e':':f');
keys.push(code);ends.push(code);continue;
}
const start=tape[p++]+(mercy?':m:':':d:'),n=tape[p++],a=[],b=[];
for(let j=0;j<n;j++){
const k=tape[p++],t=instances[k],prefix=(t.groupIdx===0?'M':'S')+':'+t.hex+':'+t.death+':';
const hp=top[k]===undefined?t.hp:top[k],low=bottom[k]===undefined?t.hpLow:bottom[k];
a.push(prefix+hp+':'+low);b.push(prefix+low+':'+low);
top[k]=tape[p++];bottom[k]=tape[p++];p++;
}
if(n>1&&!skillDmg[ci].decay){a.sort();b.sort();}
keys.push(start+a.join(','));ends.push(start+b.join(','));
}
return keys.join(';')+'>'+ends.join(';');
}
function solverVisitedRuns(minRuns,combo){
const visitedRuns=minRuns.length===1?minRuns[0]:[].concat(...minRuns.filter(Boolean));
if(raceMulKills&&raceMulKills.c===combo){
for(const r of visitedRuns)if(r.lastMainKill>=0)raceMulKills.k.add(r.lastMainKill);
for(const list of minRuns)if(list)for(const k of list.kills)raceMulKills.k.add(k);
}
return visitedRuns;
}
function solverReplayPlan(phase,combo,skillDmg,lastCI,mercyFinal,killTargets,total,hasFource,eggCIs,tensionMul,evaluation,assign){
const route=_solverUseStats&&phase==='kill'&&evaluation&&evaluation.field&&lastCI>=SOLVER_ROUND_SIZE&&!mercyFinal?evaluation.field:null;
if(solverFast&&route)solverRouteSuffix(route,lastCI,assign);
const leaveAll=mercyFinal&&phase==='main'&&!hasFource&&!_solverUseStats&&!solverFieldMetal&&killTargets[0].count===1&&!(raceMulKills&&raceMulKills.c===combo);
const fin=skillDmg[lastCI],barrel=!_solverUseStats&&total>1&&!!fin&&fin.numeric&&!fin.random&&(fin.tgt==='A'||fin.tgt==='G');
const common=solverFast&&evaluation&&evaluation.neutral&&!eggCIs.length&&tensionMul===1&&!hasFource&&evaluation.trace&&evaluation.captureActions?evaluation.neutral:null;
return{route,leaveAll,barrel,common};
}
function solverReplayAlive(s,ci,lastCI,sd,route){
if(solverFast&&route&&ci&&!(route.suffix[ci]&(1<<(s.allAlive?route.full:s.mask))))return null;
const alive=s.allAlive?s.sim:s.sim.filter(i=>i.alive);
return _solverUseStats&&ci===lastCI&&alive.length>1&&sd.tgt==='S'?null:alive;
}
function solverReplayState(saved,fork,common,instances,eggAssign,inlineFource,hasFource,describe,inspect,traced){
if(solverFast&&(saved||fork))return saved||common||fork.shared?snapshot(saved||fork.st):fork.st;
return{sim:instances.map((inst,index)=>({index,hex:inst.hex,groupIdx:inst.groupIdx,death:inst.death,hp:inst.hp,hpLow:inst.hpLow,killFloor:inst.killFloor,alive:true,hist:0,top:inst.hp})),numericKills:eggAssign||inlineFource?[]:null,eggBenefited:eggAssign?[]:null,fourceBenefited:inlineFource?[]:null,tape:describe||inspect?[]:null,trace:traced?[]:null,r1Removal:false,actualAT:0,fourceOn:!inlineFource&&hasFource,
mainKilled:false,lastMainKill:-1,weakKill:-1,companionKilled:false,allAlive:true,fallbackKind:undefined};
}
function solverReplayChoices(combo,skillDmg,blockRule,assign,tableOf,stepOf,stepReason,lastCI,hasFource,inlineFource,fourceCI,ordersOf,effectiveFEls,barrel){
const fin=skillDmg[lastCI];
const rejectedAtOnce=solverFast&&solverReplayReject(combo,blockRule,assign,tableOf,stepOf,stepReason,lastCI);
const lean=(picked,alive,sd,ci,on,mul,lv)=>{
const options=picked.options;
for(const o of options){const step=stepOf(o[0],sd,ci,0,on,mul,lv);if(step.dead||step.uncertain)return picked;}
let group=SolverActionGate.locksGroup(fin.sk)?combo[lastCI].tgtGroup:undefined;
if(fin.tgt==='G'&&group===undefined){const counts=[];for(const t of alive)counts[t.groupIdx]=(counts[t.groupIdx]||0)+1;group=-1;for(let g=0;g<counts.length;g++)if(counts[g]>(counts[group]||0))group=g;}
const hit=fin.tgt==='G'?alive.filter(t=>t.groupIdx===group):alive,lit=hasFource&&(!inlineFource||lastCI>fourceCI);
if(!solverFast||!fin.orders)ordersOf(lastCI,fin);
const need=options.map(o=>{
const t=o[0],pos=hit.indexOf(t);
if(pos<0)return null;
const row=tableOf(fin,pos,lit)[t.hex],d=row?solverReplayDamage(fin,t.hex,row,lit?effectiveFEls:null,1,99).min:0;
return{top:t.top,d};
});
const order=options.map((o,i)=>i).sort((i,j)=>{
const a=need[i],b=need[j];
if(!a||!b)return a?-1:b?1:i-j;
const x=a.d>0?a.top*b.d:(b.d>0?1:0),y=b.d>0?b.top*a.d:(a.d>0?1:0);
return y-x||i-j;
});
if(!order[0])return picked;
const list=order.map(i=>options[i]);
return{targets:list[0],options:list,reason:null};
};
return(picked,ci,sd,on,mul,lv,alive,s,forks,fork)=>{
const trace=s.trace;
if(barrel&&ci<lastCI&&sd.numeric)picked=lean(picked,alive,sd,ci,on,mul,lv);
if(!solverFast&&fork&&ci<=fork.ci){
while(fork&&fork.ci>ci)fork=fork.prior;
if(fork&&fork.ci===ci)picked.targets=picked.options[fork.option];
return picked;
}
let branch;
let first=0;
if(rejectedAtOnce&&_solverUseStats&&!trace&&ci<lastCI){
while(first+1<picked.options.length&&rejectedAtOnce(picked.options[first],ci,sd,on,mul,lv,s.mainKilled))first++;
if(first){if(s.lastMainKill>=0)forks.kills.push(s.lastMainKill);picked.targets=picked.options[first];}
}
for(let k=picked.options.length-1;k>first;k--){
if(rejectedAtOnce&&!trace&&rejectedAtOnce(picked.options[k],ci,sd,on,mul,lv,s.mainKilled)){if(s.lastMainKill>=0)forks.kills.push(s.lastMainKill);continue;}
if(!solverFast)forks.push({ci,option:k,prior:fork});
else forks.push({ci,option:picked.options[k].map(t=>t.index),shared:!!branch,st:branch||(branch=snapshot(s))});
}
return picked;
};
}
function solverReplayFates(fates,ci,index,ahead,target,mainKilled,stepReason){
const key=solverFast&&solverFateKey(index,ahead,mainKilled);
if(solverFast&&fates[ci][key])return fates[ci][key];
const row=SOLVER_STEP_FATES.map(fate=>!!stepReason(ci,target,fate,mainKilled,ahead));
if(solverFast)fates[ci][key]=row;
return row;
}
function solverReplayRuns(minRuns,assigns,play,repeats){
return i=>{
if(solverFast&&minRuns[i])return minRuns[i];
const eggAssign=assigns[i];
const pending=[];pending.kills=[];
if(repeats)pending.chips=new Set();
const list=[play(eggAssign,null,pending)];
list.kills=pending.kills;
list.more=()=>{
while(pending.length){
const fork=pending.pop();
if(solverFast&&repeats&&solverRepeatedTarget(repeats,pending,fork.ci,fork.option[0],fork.st,false,eggAssign&&eggAssign[fork.ci])===null)continue;
const run=play(eggAssign,fork,pending);
if(run){list.push(run);return true;}
}
return false;
};
return minRuns[i]=list;
};
}
function solverPreferredEggs(lows,assigns,i,k){
if(i+1===assigns.length||solverFast&&lows.triedKills&1<<k)return null;
if(solverFast)lows.triedKills|=1<<k;
const cmp=solverOrder.egg(k),preferred=[];
for(let j=i+1;j<assigns.length;j++)if(assigns[j]&&cmp(assigns[j],assigns[i])<0)preferred.push(j);
return preferred.sort((x,y)=>cmp(assigns[x],assigns[y]));
}
function solverAimMask(total,targets){
let mask=0;
if(total<=SOLVER_MAX_ACTIONS)for(const t of targets)mask|=1<<t.index;
return mask;
}
function solverEquivalentTarget(previous,candidate,positional){
return!positional&&previous&&previous.groupIdx===candidate.groupIdx&&previous.hex===candidate.hex&&previous.death===candidate.death&&previous.hist===candidate.hist&&previous.killFloor===candidate.killFloor;
}
function solverEquivalentSlots(combo,forms,bases,prev,slots,metal,pri){
let lead=0,first=0;
for(let i=0,n=slots?slots.length:combo.length;i<n;i++){
const s=slots?slots[i]:i,v=combo[s],form=forms&&forms[i];
const base=bases[i]=metal?v.id+'|'+(v.equip||'')+'|'+(v.hits||0)+'|'+v.at+'|'+(v.tgtGroup!==undefined?v.tgtGroup:''):
solverFast&&form?form.sig||(form.sig=solverVariantId(v)):solverVariantId(v);
let at=i-1;
while(at>=0&&bases[at]!==base)at--;
prev[i]=!slots?at:at<0?0:prev[at]|1<<at;
if(pri&&pri[s]){lead|=1<<i;if(pri[s]===2)first|=1<<i;}
}
if(slots){prev.lead=lead;prev.first=first;}
return prev;
}
function solverQueueVariant(n,assignmentSearch,raceMulQueue){
const k=solverComboFacts(n,assignmentSearch.forms).sig;
if(!raceMulQueue.seen.has(k)){raceMulQueue.seen.add(k);raceMulQueue.queue.push(n);}
}
function solverMetalPadBounds(nonMetalSups,effDeath,chars){
const reaches=(sk,hex,eq,all)=>{const hits=getEquipHitCount(sk,eq),eff=actionPlus1(sk,eq),need=monHpMin(MONSTER_DB[hex].s[0]),hit=c=>{const r=calcSkillDamage(sk,c.stats,hex,null,eff,eq);return!!r&&r.max*hits>=need;};return need<=0||(all?(solverUseStatsEnabled()?chars:[{stats:MIN_STATS}]).every(hit):chars.some(hit));};
const excluded=(list,all)=>{
const set=new Set(),seen=new Set();
for(const row of METAL_PADDING){
const id=row[5];
if(seen.has(id))continue;
seen.add(id);
const sk=lookupSkill(id);
if(!sk||sk.target==='S'||sk.target==='G')continue;
if(list.some(g=>MONSTER_DB[g.hex]&&reaches(sk,g.hex,row[3],all)))set.add(id);
}
return set;
};
const excludedPads=excluded(nonMetalSups),stay=nonMetalSups.filter(g=>effDeath(g)===0);
const excludedPadsAfterMercy=stay.length===nonMetalSups.length?excludedPads:excluded(stay);
excludedPads.soft=excluded(nonMetalSups,true);excludedPadsAfterMercy.soft=excludedPadsAfterMercy===excludedPads?excludedPads.soft:excluded(stay,true);
return{reaches,excludedPads,excludedPadsAfterMercy};
}
function solverSwapIndex(pool,ordered,emitted){
const key=c=>{const s=c.map(v=>solverVariantId(v));return(ordered?s:s.filter((x,i)=>c[i].at>0).sort().concat(s.map((x,i)=>c[i].at>0?'':x))).join('\x1d');};
const seen=emitted||new Set();
if(!seen.size)for(const c of pool)seen.add(key(c));
return combo=>{
const sig=key(combo);
if(seen.has(sig))return false;
seen.add(sig);
return true;
};
}
function solverPriSwapCombos(combo,hexId,pool,ordered,assignmentSearch,baseRank,addOrder,emitted){
const mon=MONSTER_DB[hexId];
if(!mon||solverFieldMetal&&[hexId,...(_solverFieldHexes||[])].some(isMetalHex))return[];
const fresh=solverSwapIndex(pool,ordered,emitted);
const fast=lookupSkill(SKILL_ID.しっぷうづき),fan=[],spear=[],out=[];
combo.forEach((v,i)=>{
const sk=lookupSkill(v.id);
if(!sk||!(v.at>0)||v.equip||v.needle||v.earlyKill||_actionPri(v))return;
const rep=SOLVER_BASIC_SKILLS.includes(v.id)?1:0;
for(const eq of SOLVER_PRI_WEAPONS)if(solverWeaponCompatible(sk,eq))fan.push({i,a:{...v,equip:eq,note:WEAPON_META[eq].note,priSwap:true},rep,mul:(sk.mul||1)*solverTypeMul(sk,eq,mon)});
if(v.at===fast.at[0]&&v.id!==fast.id)spear.push({i,a:{id:fast.id,jp:fast.jp,en:fast.en,at:v.at,equip:'',note:'',hits:1,...(v.tgtGroup!==undefined?{tgtGroup:v.tgtGroup}:{})}});
});
fan.sort(solverOrder.prioritySwap);
for(const{i,a}of[...fan,...spear]){
const c=sortComboByPriority(combo.map((v,j)=>j===i?a:v));
if(fresh(c))out.push({combo:c,swapped:a,original:combo[i]});
}
if(addOrder){
const plainRank=seq=>priOrderOK(seq)?getRankOrderValue(findBestAssignment(seq,assignmentSearch).rating):0;
for(const{combo:sw,swapped,original}of out){
const floor=ordered?nc=>plainRank(nc.map(v=>v===swapped?original:v)):()=>baseRank;
const o=findBestOrderedAssignment(sw,assignmentSearch,1,null,ordered?floor:null),b=o.best;
if(o.resume||b.rating&&getRankOrderValue(b.rating)>floor(o.combo))addOrder(o);
}
}
return out;
}
function getSkillEquipOpts(id,hexId,kind,base){
const options=solverFast&&solverCachedEquipments(id,hexId);
const result=options?options.all:solverEquipChoices(id,hexId,solverBlockRuleEnabled());
if(kind==='screen'){
const forms=[base];
if(!base.needle&&(!base.equip||WEAPON_META[base.equip]&&WEAPON_META[base.equip].generic)){
for(const o of result)forms.push({...base,...o});
if(!base.equip)for(const o of solverPriSwapCombos([base],hexId,[]))forms.push(o.swapped);
}
return forms;
}
if(kind!=='first'&&kind!=='plain'&&kind!=='multiplier')return result;
if(options&&options[kind])return options[kind];
const selected=kind==='first'?result.slice(0,1):result.filter(o=>!!weaponMetaValue(o.equip,'wmul')===(kind==='multiplier'));
if(options)options[kind]=selected;
return selected;
}
function solverMinimumDamageBound(action,hexId,chars,fource,priority,withSpread=false,position){
const sk=lookupSkill(action.id),dm=sk&&sk.dmg;
if(!sk||!(action.at>0)||action.equip==='miss'||isSolverNonDamageRemoval(action)||dm&&!dm.rises)return{chip:0,head:0,removal:0,spread:0};
const mon=MONSTER_DB[hexId],hp=mon&&mon.s[0],limit=hp&&monHpMin(hp);
const memo=solverFast&&solverMinimumRecord(action,sk,hexId,chars,fource,priority,position);
let low=memo?memo.lows.get(memo.lowKey):undefined;
if(low===undefined){
const party=chars&&chars.map(c=>c.stats);
const forms=priority!==undefined||action.equip||action.needle?[action]:[action,...getSkillEquipOpts(action.id,hexId).map(o=>({...action,...o}))];
const forces=fource===undefined?[null,...Object.values(FOURCE_EL)]:fource?[null,fource]:[null];
const points=equip=>{
if(party)return party;
if(sk.dmg||sk.fixedDmg)return[priority?SOLVER_STAT_KEYS.reduce((st,key)=>{st[key]=solverStatMin(key,0,true);return st;},{}):MIN_STATS];
const lo=solverStatMin('atk',equip,priority),def=mon.s[2];
return[...new Set([lo,...SOLVER_DEF_RATIOS.map(r=>Math.floor(def/r)+1)].map(atk=>Math.max(lo,Math.min(999,atk))))].map(atk=>({...MIN_STATS,atk}));
};
low=Infinity;
for(const form of forms)for(const force of forces){
const eff=actionPlus1(sk,form.equip),key=memo&&JSON.stringify([hexId,form.equip||'',eff,force,memo.statsKey]);
let value=memo?memo.known.get(key):undefined;
if(value===undefined){
value=Infinity;
for(const st of points(form.equip)){
const d=calcSkillDamage(sk,st,hexId,force,eff,form.equip,position);
if(!d||!Number.isFinite(d.min)||!Number.isFinite(d.max)||d.max<0){value=0;break;}
if(d.max<value)value=d.max;
}
if(!Number.isFinite(value))value=0;
if(memo)memo.known.set(key,value);
}
if(value<low)low=value;
}
if(memo)memo.lows.set(memo.lowKey,low);
}
const hits=SolverActionGate.hits(action),chip=low*hits,head=low*Math.max(0,hits-1);
let spread=0;
const equip=withSpread&&(action.equip||solverDefaultEquip(sk));
if(withSpread&&!sk.fixedDmg&&!weaponMetaValue(equip,'fixedDmg')&&!METAL_ONLY_WEAPONS.has(equip)&&!isSolverRandomTargetSkill(sk)){
if(dm)spread=2*dm.s;
else if(priority){
const lowest=solverStatMin('atk',equip,true),r=calcPhysicalDamageRange(lowest,mon.s[2],sk.mul);
if(r.min>0)spread=r.max-r.min;
}
const cut=n=>Math.max(0,Math.floor(n-1e-6)),type=solverTypeMul(sk,action.equip,mon);
if(type!==1)spread=cut(spread*type);
if(sk.el)spread=Math.floor(spread*mon.s[sk.el]/100);
else if(fource)spread=fource.reduce((lo,el)=>Math.min(lo,cut(Math.floor(spread*mon.s[el]/100)*1.1)),spread);
spread*=hits;
}
return Object.freeze({chip,head,spread,removal:head>=limit?2:chip>=limit?1:0});
}
function solverCertainEarlyClear(combo,targets,start,priority,party,costs){
if(targets.length!==1)return-1;
const{hex:hexId,count=1}=targets[0],mon=MONSTER_DB[hexId];
if(count>1){
if(!costs&&(!priority||solverFieldMetal||combo.length>SOLVER_ROUND_SIZE||combo[combo.length-1].id!==SKILL_ID.みのがす))return-1;
let left=count,last=0,limit=count;
for(let i=start;i<combo.length;i++){
const v=combo[i];
if(!(v.at>0))continue;
const sk=lookupSkill(v.id);
if(!costs&&sk.target!=='S')continue;
if(costs&&atkDecay(sk))continue;
if(v.aoeK&&v.aoeK<limit)limit=v.aoeK;
let cost=solverFast&&costs?costs.get(v):undefined;
if(cost===undefined){
const removal=(!costs||sk.dmg)&&solverMinimumDamageBound(v,hexId,null,null,priority).removal;
if(!costs&&removal>1)return i;
cost=!removal?0:sk.target==='S'?1:sk.target==='A'||sk.target==='G'?-(v.aoeK||1):0;
if(solverFast&&costs)costs.set(v,cost);
}
if(cost<0){if(last)return i;last=-cost;}
else left-=cost;
if(left<(costs?last:1)||last>limit)return i;
}
return-1;
}
if(!mon||solverFieldMetal&&isMetalHex(hexId))return-1;
const fource=getFourceEls(combo),chars=solverUseStatsEnabled()?party||readCharStatsFromDom():null,limit=monHpMin(mon.s[0]),fin=solverFinalActionIndex(combo,true);
let chip=0;
for(let ci=start;ci<fin;ci++){
chip+=solverMinimumDamageBound(combo[ci],hexId,chars,fource,priority).chip;
if(chip>=limit)return ci;
}
return-1;
}
function solverGroupCanonical(combo,groups){
const a=groups[1],b=groups[2];
if(!b||a.hex!==b.hex||(a.count||1)!==(b.count||1)||a.death!==b.death)return true;
const sig=['','',''];
for(const v of combo){
const sk=lookupSkill(v.id);
if(sk&&(sk.target==='A'?atkDecay(sk):sk.target==='G'&&v.tgtGroup===undefined))return true;
if(v.tgtGroup>0)sig[v.tgtGroup]+=[v.id,v.equip||'',v.at,v.hits||0,v.aoeK].join('|')+'\x1e';
}
if(sig[1]===sig[2])return true;
return solverSortedSignature(sig[1])>=solverSortedSignature(sig[2]);
}
function solverKillerComparison(action,hex,stats,sk,rep,statsOn){
const known=solverFast&&_solverDmgCache.search.killer,key=solverFast&&solverKillerKey(action,hex,stats,statsOn);
if(key&&known.has(key))return known.get(key);
const repSk=lookupSkill(rep),basic={id:rep,jp:repSk.jp,at:action.at,equip:action.equip||solverDefaultEquip(sk)};
const ok=st=>solverStrongerHit(sk,action,hex,st,repSk,basic);
let found=statsOn&&ok(stats);
if(!statsOn){
if(solverFieldMetal&&isMetalHex(hex))found=ok(MIN_STATS);
else if(!solverFast||!solverKillerDominated(action,hex,sk,basic,repSk)){
const st={...MIN_STATS,atk:999};
found=ok(st);
for(let m=solverStatMin('atk',action.equip);m<999&&!found;m++){st.atk=m;found=ok(st);}
}
}
if(key)known.set(key,found);
return found;
}
function solverElementWhiffCount(el,targets,grouped){
if(!el)return 0;
const cache=solverFast&&grouped&&solverElementRecord(targets);
if(cache&&cache[el]!==undefined)return cache[el];
let count=0;
for(const t of targets)if(solverTargetImmuneToElement(el,t.hex,true))count+=t.count||1;
if(cache)cache[el]=count;
return count;
}
function solverStructureGroups(groups){
const metalGroup=[],groupMax=[],groupBlocks=[];
let openOther=0,openMetal=0,guardedOther=0,guardedMetal=0,largest=0,metalAlive=0;
for(const t of groups){
const metal=solverFieldMetal&&isMetalHex(t.hex),blocked=MONSTER_DB[t.hex].s[4]>0,count=t.count||0;
metalGroup.push(metal);groupMax.push(count);groupBlocks.push(blocked&&!metal);
if(metal)metalAlive+=count;
if(count<=0)continue;
largest=Math.max(largest,count);
if(blocked){if(metal)guardedMetal+=count;else guardedOther+=count;}
else if(metal)openMetal+=count;else openOther+=count;
}
return{metalGroup,groupMax,groupBlocks,metalAlive,openOther,openMetal,guardedOther,guardedMetal,largest};
}
function solverStructureStep(s,v,field,move,bounds,estimate){
if(solverFast&&field)return solverStructureBounds(s,v,field,move,bounds,estimate);
if(!v||v===true){
const groups=s.killTargets||s,field=solverFast?solverStructureField(groups,v):solverStructureGroups(groups);
if(groups===s)return field;
const{metalGroup,groupMax,metalAlive,largest}=field,other=s.T-metalAlive;
return{walk:s,metalGroup,groupMax,metalAlive,largest:Math.max(1,largest),metalSups:solverFieldMetal?solverMetalCompanionCount():0,execs:0,otherMax:other,otherMin:other,hitCap:0};
}
const{killTargets,planType,mercyCertain}=s.walk,{metalGroup,metalAlive}=s;
if(v.id===SKILL_ID.みのがす){
const groupMax=s.groupMax=s.groupMax.slice();
for(let gi=planType==='kill_mercy_clear'?0:1;gi<killTargets.length;gi++){
const g=killTargets[gi],killed=gi===0?1:0,drop=(mercyCertain?mercyCertain[gi]:g.death>0)?g.count:killed;
s.otherMin-=g.death>0?g.count:killed;s.otherMax-=drop;groupMax[gi]=Math.max(0,groupMax[gi]-drop);
}
return true;
}
if(!(v.at>0))return true;
if(s.metalSups&&isMetalExecutionAction(v))return++s.execs<=metalAlive;
const sk=lookupSkill(v.id),g=v.tgtGroup,tgt=sk?sk.target:'S',groupMax=s.groupMax,hitCap=s.hitCap;
if(g!==undefined&&metalGroup[g]&&!isMetalActionSkill(v))return false;
const aliveMax=s.otherMax+metalAlive,aliveLow=Math.max(1,Math.max(0,s.otherMin-hitCap)+metalAlive);
if(aliveMax<1||g!==undefined&&(groupMax[g]||0)<1)return false;
if(sk&&sk.aimGroup&&!groupMax.some((n,gi)=>solverMayHit(v,sk,killTargets[gi],gi,true,metalGroup[gi]?n:n-hitCap,n)))return false;
if(v.aoeK!==undefined){
if(g!==undefined){const n=groupMax[g]!==undefined?groupMax[g]:0;if(metalGroup[g]?v.aoeK!==n:v.aoeK>n||v.aoeK<Math.max(1,n-hitCap))return false;}
else if(v.aoeK>aliveMax)return false;
else if(v.aoeK<aliveLow&&v.aoeK<aliveLow-solverElementWhiffCount(sk.el,killTargets,true))return false;
}else if(isSolverRandomTargetSkill(sk)&&aliveLow>1)return false;
s.hitCap+=v.aoeK!==undefined?v.aoeK:tgt==='A'?s.otherMax:tgt==='G'||tgt==='RG'?(g!==undefined&&groupMax[g]!==undefined?groupMax[g]:Math.max(...groupMax)):tgt==='RA'||tgt==='RS'?Math.max(v.hits||0,1):1;
return true;
}
function solverCandidateStructureOK(rawCombo,walk,out={}){
const{isMetal,killTargets,T,effMon:K,targets,start,priority,chars}=walk;
if(killTargets&&!solverGroupCanonical(rawCombo,killTargets))return false;
if(start)return solverCertainEarlyClear(rawCombo,targets,start,priority,chars)<0;
if(targets){
const random=rawCombo.findIndex((v,ci)=>ci<rawCombo.length-1&&solverRandomLast(v));
if(random>=0){out.rejectLast=random+1;return false;}
if(solverFast&&solverBlockRuleEnabled()&&!solverBlockCoverage(rawCombo,targets,out))return false;
const early=solverCertainEarlyClear(rawCombo,targets,0,undefined,chars);
if(early>=0){out.rejectLast=early;return false;}
if(solverRaceMulIndex(rawCombo,true)===null){out.rejectLast=Infinity;return false;}
if(priority)out.priority=solverCertainEarlyClear(rawCombo,targets,0,true,chars)>=0;
}
if(isMetal||!killTargets||T<=1)return true;
const state=solverStructureStep(walk);
if(solverFast&&!solverReachableRemovals(rawCombo,state,K))return false;
for(const v of rawCombo)if(!solverStructureStep(state,v))return false;
return true;
}
function solverSearchFlags(r){if(!arguments.length)return{incomplete:_solverSearchIncomplete,limited:_solverSearchLimited};if(r&&r.incomplete)_solverSearchIncomplete=true;if(r&&r.limited)_solverSearchLimited=true;}
function solverRaceMulAdd(c,{T,hexId,assignmentSearch,raceMulQueue},kills){
if(solverRaceMulIndex(c)>=0)return;
const dmg=solverIndicesOf(c,v=>v.at>0);
for(const i of T===1?dmg.filter(makeFinisherGate(c)):c[c.length-1].id===SKILL_ID.みのがす?kills||dmg:dmg.slice(-1)){
const v=c[i];
if(!(v.at>0)||v.needle||solverFieldMetal&&isMetalExecutionAction(v)||v.equip&&!(WEAPON_META[v.equip]&&WEAPON_META[v.equip].generic))continue;
for(const o of getSkillEquipOpts(v.id,hexId,'multiplier')){
const n=c.slice();n[i]={...v,...o};
solverQueueVariant(n,assignmentSearch,raceMulQueue);
}
}
}
function expandComboEquipVariants(combos,hexId,checkOnly=false){
if(!hexId||!MONSTER_DB[hexId])return combos;
const metal=solverFieldMetal&&isMetalHex(hexId),result=[];
const targets=(_solverFieldHexes||[hexId]).map((hex,gi)=>({hex,count:_solverGroupCounts?_solverGroupCounts[gi]:1}));
const guarded=solverBlockRuleEnabled()&&targets.every(t=>!(t.count>0)||MONSTER_DB[t.hex].s[4]>0);
const blocked=action=>guarded&&action.at>0&&!solverActionAntiBlock(action);
const prepare=(action,shut=blocked(action),one)=>{
const plain=shut?[]:[{action,kind:0}];
const opts=action.at===0||action.equip||action.needle||solverFieldMetal&&isMetalExecutionAction(action)?[]:getSkillEquipOpts(action.id,hexId,'plain');
const hasGeneric=opts.some(option=>WEAPON_META[option.equip].generic),all=hasGeneric?[]:plain;
for(const option of opts){
const equipped={...action,...option};
if(shut&&blocked(equipped))continue;
if(action.tgtGroup!==undefined&&!action.supTarget&&targets[action.tgtGroup]&&!weaponMetaValue(option.equip,'pri')){
const sk=lookupSkill(action.id);
if(sk&&!actionPlus1(sk,option.equip)&&!solverWeaponPurposeOK(equipped,sk,[targets[action.tgtGroup]],null,null,0))continue;
}
const generic=!!WEAPON_META[option.equip].generic,choice={action:equipped,kind:generic?2:1};
if(!generic)plain.push(choice);
if(hasGeneric)all.push(choice);
if(one&&all.length)break;
}
return{shut,plain,all,modes:hasGeneric?2:plain.length>(shut?0:1)?1:0};
};
if(checkOnly)return!guarded?combos:combos.filter(action=>!blocked(action)||prepare(action,true,true).all.length>0);
const formsOf=solverFast?solverEquipmentIndex(prepare):prepare;
const forms=[],bases=[],prev=[],slots=[],at=[],picked=[];
for(const combo of combos){
let bare=true,modes=0;
for(let i=0;i<combo.length;i++){
const form=forms[i]=formsOf(combo[i]);
if(form.shut)bare=false;
if(form.modes>modes)modes=form.modes;
}
if(bare)result.push(combo);
if(!modes)continue;
picked.length=combo.length;
solverEquivalentSlots(combo,forms,bases,prev);
for(let mode=1;mode<=modes;mode++){
let last=-1;
for(let i=0;i<combo.length;i++){
const choices=slots[i]=mode===2?forms[i].all:forms[i].plain;
if(!choices.length){last=-1;break;}
for(const choice of choices)if(choice.kind>=mode){last=i;break;}
}
if(last<0)continue;
const enumerate=(slot,matched)=>{
if(slot===combo.length){
const equipped=picked.slice(),sorted=sortComboByPriority(equipped);
if(combo.finishRank!==undefined)sorted.finishRank=combo.finishRank;
if(combo.sourceIndex!==undefined)sorted.sourceIndex=combo.sourceIndex;
if(sorted.some((action,i)=>action!==equipped[i])&&(metal||solverFieldMetal&&equipped.some(isMetalExecutionAction)))return;
result.push(sorted);
return;
}
for(let k=prev[slot]<0?0:at[prev[slot]];k<slots[slot].length;k++){
const choice=slots[slot][k],hasMatch=matched||choice.kind>=mode;
if(!hasMatch&&slot>=last)continue;
picked[slot]=choice.action;at[slot]=k;
enumerate(slot+1,hasMatch);
}
};
enumerate(0,false);
}
}
return result;
}
function solverATOrder(forms,bat,split,hexId,open=false){
const variants=open?forms:expandComboEquipVariants(forms,hexId,true);
let late=variants.length;
while(split&&late>0&&isSolverRandomTargetSkill(lookupSkill(variants[late-1].id)))late--;
if(variants.some(v=>v.at>=bat))return{variants,late};
const sequence=variants.map((_,i)=>i).sort((a,b)=>(a>=late)-(b>=late)||solverOrder.at(variants[a],variants[b])||a-b);
return{variants,late,sequence};
}
function solverATTable(costs,target,maxSlots){
const late=costs.length,index=new Map();
for(let i=0;i<late;i++){
const at=costs[i];
if(!(at>0))continue;
const list=index.get(at);
if(list)list.push(i);else index.set(at,[i]);
}
const words=(target>>>5)+1,rows=new Array(late+1),single=new Uint32Array(words);
rows[late]=new Uint32Array(Math.max(0,maxSlots-1)*words);
for(let i=late-1;i>=0;i--){
const at=costs[i],suffix=rows[i+1];
const offset=at>>>5,bits=at&31,bit=1<<bits;
if(maxSlots<2||!(at>0)||at>target||single[offset]&bit){rows[i]=suffix;continue;}
single[offset]|=bit;
const row=rows[i]=suffix.slice();
for(let slots=2;slots<=maxSlots;slots++){
const source=slots===2?single:row,previous=Math.max(0,slots-3)*words,current=(slots-2)*words;
for(let word=offset;word<words;word++){
const from=previous+word-offset;
row[current+word]|=source[from]<<bits;
if(bits&&word>offset)row[current+word]|=source[from-1]>>>(32-bits);
}
}
}
return{index,words,rows,target,maxSlots};
}
function buildSolverATSearch(order,target,maxSlots,table){
const{variants,late,sequence}=order;
if(!table){
const costs=Array(late);
for(let i=0;i<late;i++)costs[i]=variants[i].at;
table=(solverFast?solverCachedATTable:solverATTable)(costs,target,maxSlots);
}
const{index,words,rows}=table;
const canReach=(start,slots,at)=>{
if(slots===0)return at===0;
if(at<=0||at>table.target)return false;
if(slots===1){const hits=index.get(at);return!!hits&&hits[hits.length-1]>=start;}
return!!(rows[start][(slots-2)*words+(at>>>5)]&(1<<(at&31)));
};
const reachesDepth=(start,at,min,max,withFinisher=false,plain=true)=>{
for(let slots=min;slots<=max;slots++){
if(plain&&canReach(start,slots,at))return true;
if(withFinisher&&slots>0)for(let i=late;i<variants.length;i++){
const cost=variants[i].at;
if(cost>0&&canReach(start,slots-1,at-cost))return true;
}
}
return false;
};
return{variants,late,sequence,canReach,reachesDepth,index,table};
}
function solverOpeningReach(T,bat,canRound2,round2Cost,planType,metalCount){
if(metalCount)return planType==='kill_all';
const variants=expandSolverCombos(T),search=buildSolverATSearch({variants,late:variants.length},bat,canRound2?SOLVER_MAX_ACTIONS:SOLVER_ROUND_SIZE);
const spaces=solverRoundSpaces(bat,round2Cost,canRound2,null,(key,target,round,min,max)=>{
if(key==='r2b'&&planType!=='kill_all')min-=planType==='kill_mercy_clear'?2:1;
return{target,round,min,max};
}).filter(s=>search.reachesDepth(0,s.target,s.min,s.max));
if(!spaces.length)return null;
const onlySecond=spaces.every(s=>s.round===2);
const killOnly=planType==='kill_all'||onlySecond&&spaces.every(s=>!search.reachesDepth(0,s.target,s.min,s.max-1));
if(solverFast&&T>1){
_solverGoldState.onlySecond=onlySecond;
if(killOnly||planType==='kill_mercy_clear')_solverGoldState.openingForms=variants;
}
return killOnly;
}
function solverSingleHitBounds(v,hexId,chars,hexes,lit,mul,screen,low){
const forms=screen?getSkillEquipOpts(v.id,hexId,'screen',v):[v];
const row=chars.map((c,a)=>{
let top=0,floor=0,most=0,raise=0,weak=Infinity,head=Infinity;
for(const u of forms){
const sk=lookupSkill(u.id),lock=getSkillClassLock(u),hits=SolverActionGate.hits(u),boost=mul>1&&solverEggDamageAction(u,sk);
if(lock&&c.job!==12&&!lock.includes(c.job))continue;
const orders=solverActionDamageOrders(u,sk,hits,c,hexes,1,lit)[0];
for(let on=lit?1:0;on>=0;on--){
const r=(on?orders.dmgF:orders.dmg)[hexId];
if(!r.hit||actionAtUnstable(u,r.min,r.max))continue;
head=Math.min(head,(hits-1)*r.hit.max);top=Math.max(top,r.max);floor=Math.max(floor,r.min);weak=Math.min(weak,r.max);
if(boost){const t=solverActionDamage(sk,hexId,on?lit:null,r.hit,hits,mul,actorLv(chars,null,a));most=Math.max(most,t.max);raise=Math.max(raise,t.min);}
}
}
return weak===Infinity?null:{top,floor,weak,head,most:Math.max(top,most),raise:Math.max(floor,raise)};
});
if(low){
let chip=Infinity,head=Infinity;
for(const p of row)if(p){chip=Math.min(chip,p.weak);head=Math.min(head,p.head);}
return{chip:Math.min(low,chip),head:Math.min(low,head),removal:head>=low?2:chip>=low||forms.every(u=>u.earlyKill||solverRandomLast(u))?1:0};
}
row.priority=forms.some(_actionPri);
row.high=row.base=row.gain=row.boost=-1;
for(const p of row)if(p){
row.high=Math.max(row.high,p.top);row.base=Math.max(row.base,p.floor);
row.gain=Math.max(row.gain,p.most);row.boost=Math.max(row.boost,p.raise);
}
return row;
}
function solverSingleRemovalCapacity({variants,reachesDepth},hexId,bat,depths){
const mon=MONSTER_DB[hexId],hp=mon&&mon.s[0];
if(!(hp>0)||!Number.isFinite(hp)||solverFieldMetal&&isMetalHex(hexId)||mon.s[4]>0&&!_solverUseStats)return null;
const chars=solverUseStatsEnabled()?readCharStatsFromDom():null;
const make=()=>{
const limit=monHpMin(hp),hexes=[hexId],removal=[],values=[],last=[];
for(let i=0;i<variants.length;i++){
const v=variants[i];
if(!(v.at>0)||isSolverNonDamageRemoval(v)||v.at>bat||!reachesDepth(0,bat-v.at,depths[0]-1,depths[depths.length-1]-1)){removal[i]=values[i]=last[i]=0;continue;}
const b=chars?solverSingleHitBounds(v,hexId,chars,hexes,null,1,true,limit):solverMinimumDamageBound(v,hexId,null);
removal[i]=b.removal||+(v.earlyKill||solverRandomLast(v));
values[i]=b.chip;
last[i]=b.chip-b.head;
}
return{removal:{capacity:1,values:removal},chips:{limit,values,finalHit:last}};
};
return solverFast?solverSingleRemovalBasis(variants,hexId,chars,bat,depths,make):make();
}
function prepareSolverComboSearch(bat,monCount,maxSlots,hexId,shape){
const limits=shape.atLimits||{bat,slots:maxSlots};
let search=limits.search;
if(!search){
const variants=expandSolverCombos(monCount,shape.plain?{...shape,plain:false}:shape);
if(hexId&&monCount===1&&!solverNeedleTargetOK(hexId))solverKeep(variants,v=>!v.needDeath0);
const order=solverATOrder(variants,limits.bat,monCount>1,hexId||shape.hex);
search=limits.search=buildSolverATSearch(order,limits.bat,limits.slots);
search.once=solverOnceMap(search.variants);
}
const depths=[];
for(let depth=shape.least||1;depth<=maxSlots;depth++){
if(search.reachesDepth(0,bat,depth,depth,!shape.plain&&depth>1,!shape.lateOnly))depths.push(depth);
}
if(!depths.length)return null;
const useScreen=!!(hexId&&monCount<=1&&MONSTER_DB[hexId]);
let opts=useScreen&&solverSingleRemovalCapacity(search,hexId,bat,depths);
if(!opts&&solverFast&&shape.walk)opts=search.pruning||(search.pruning=solverWalkPruning(search.variants,shape.walk,!shape.keep,shape.round,limits.priority,limits));
return{search,depths,useScreen,opts:opts||{canon:shape.walk&&shape.walk.killTargets}};
}
function walkSolverATCombos(search,target,depth,visit,stop,rootIdx,opts={},plain,split,party){
if(solverFast&&party)opts=solverPartyBounds(search,target,depth,opts,party);
const{variants,late,sequence,canReach,index,once}=search,{removal,chips,needs,structure,before}=opts,combo=[],later=[],canon=plain!==true&&opts.canon,trace=plain===true&&opts.trace;
const lastMercy=before&&(_solverUseStats?depth:Math.min(opts.round*SOLVER_ROUND_SIZE-1,depth-(plain===true?0:1)));
const emit=(c,state,pair)=>canon&&!solverGroupCanonical(c,canon)||(trace&&trace.push([c.slice(),state,!!pair]),pair&&!split?later.push([c.slice(),state]):visit(c,state,pair));
const held=()=>plain===true?0:later.length;
const field=chips&&chips.field,finalHit=chips&&chips.finalHit;
const blocked=(removed,sum,largest)=>removal&&removed>removal.capacity||chips&&sum-(chips.all||chips.last&&removed===removal.capacity&&largest<chips.limit?0:largest)>=chips.limit;
const levels=needs&&[];
const short=(sums,i,slots,rest)=>{
if(needs)for(let k=0;k<needs.length;k++){
const c=needs[k],sum=sums[k];
if(c.maxOnly?sum>c.need:c.exact&&sum>c.need||sum+(c.upper?c.upper[i*c.span+slots*c.width+rest]:slots*c.most[i])<c.need)return true;
}
return false;
};
const walk=(start,remaining,slots,removed,chipSum,chipMax,sums,state,pair,fieldSum,fieldMax)=>{
if(stop()||pair&&stop(true,held()))return;
if(slots===0){emit(combo,state,pair);return;}
const at=slots===1?index.get(remaining):null,n=at?at.length:late;
let k=0;
if(at)while(k<n&&at[k]<start)k++;
else if(!sequence)k=start;
for(;k<n;k++){
if(stop())return;
const i=at?at[k]:sequence?sequence[k]:k;
if(i<start||before&&combo.length>=lastMercy&&before[i])continue;
const v=variants[i],rest=remaining-v.at;
if(!(v.at>0)||rest<0||(slots===1?rest!==0:!canReach(i,slots-1,rest)))continue;
const clash=solverOnceClash(once,v,combo);
if(clash>1||clash&&stop(true,held()))continue;
const r=removed+(removal?removal.values[i]||0:0),c=chips?chips.values[i]||0:0,sum=chipSum+c,largest=finalHit?(r>removed?finalHit[i]:removed?chipMax:Math.max(chipMax,finalHit[i])):Math.max(chipMax,c);
if(blocked(r,sum,largest))continue;
let spent=0,peak=0;
if(field){const f=field.values[i];spent=fieldSum+f;peak=Math.max(fieldMax,f);if(spent-(chips.all?0:peak)>=field.limit)continue;}
if(needs&&(!Number.isInteger(slots)||slots<0))continue;
const reached=needs&&(levels[slots]||(levels[slots]=[]));
if(needs)for(let j=0;j<needs.length;j++)reached[j]=sums[j]+needs[j].values[i];
if(short(reached,i,slots-1,rest))continue;
const next=state&&{...state};
if(next&&!solverStructureStep(next,v))continue;
combo.push(v);
walk(i,rest,slots-1,r,sum,largest,reached,next,pair||clash,spent,peak);
combo.pop();
}
};
if(plain!=='late'){
if(rootIdx===undefined){
const sums=needs&&needs.map(()=>0);
if(canReach(0,depth,target)&&!short(sums,0,depth,target))walk(0,target,depth,0,0,0,sums,structure,false,0,0);
}else{
const root=variants[rootIdx];
if(root&&rootIdx<late&&root.at>0&&depth>0&&canReach(rootIdx,depth-1,target-root.at)){
const r=removal?removal.values[rootIdx]||0:0,chip=chips?chips.values[rootIdx]||0:0,sums=needs&&needs.map(c=>c.values[rootIdx]);
const startState=structure&&{...structure};
if(!short(sums,rootIdx,depth-1,target-root.at)&&!blocked(r,chip,chip)&&(!startState||solverStructureStep(startState,root))){
combo.push(root);
walk(rootIdx,target-root.at,depth-1,r,chip,chip,sums,startState,false,field?field.values[rootIdx]:0,field?field.values[rootIdx]:0);
}
}
}
}
if(plain!==true&&depth>1){
const shared=solverFast&&solverTailReplay(variants,late,sequence,before,removal,chips,needs);
for(let k=late;k<variants.length;k++){
if(stop())break;
const i=sequence?sequence[k]:k,tail=variants[i];
if(!(tail.at>0)||before&&before[i])continue;
const key=shared&&shared.keyOf(i),more=shared&&shared.left.get(key)-1,seen=shared&&shared.replay.get(key);
const take=(c,at,pair)=>{
const clash=solverOnceClash(once,tail,c);
if(clash<2&&(!(pair||clash)||!stop(true,later.length))&&(!at||solverStructureStep({...at},tail)))emit([...c,tail],undefined,pair||clash);
};
if(shared)shared.left.set(key,more);
if(seen){
if(!more)shared.replay.delete(key);
const delayed=[];
for(const[c,at,pair]of seen){if(stop())break;if(pair)delayed.push([c,at]);else take(c,at,false);}
for(const[c,at]of delayed){if(stop(true))break;take(c,at,true);}
continue;
}
const list=more>0?[]:null,inner=needs?{...opts,needs:needs.map(c=>({...c,need:c.need-c.values[i]})),trace:list}:list||removal?{...opts,trace:list}:opts;
if(chips&&(before||chips.last&&chips.values[i]===chips.limit))inner.chips={...chips,all:true};
if(removal&&removal.values[i]){
if(removal.values[i]>removal.capacity)continue;
inner.removal={values:removal.values,capacity:removal.capacity-removal.values[i]};
}
if(list)shared.replay.set(key,list);
walkSolverATCombos(search,target-tail.at,depth-1,take,stop,rootIdx,inner,true);
}
}
for(const[c,state]of later){if(stop(true))return;visit(c,state,true);}
}
function prepareSolverMetalSearch(bat,maxSlots,metalCount,least,metalHPs,onlyLead){
const remaining=bat-ACT_ISSEN.at*metalCount;
if(remaining<0||metalCount>maxSlots)return null;
const padSlots=maxSlots-metalCount;
if(onlyLead||!remaining)return{remaining,padSlots};
if(!padSlots)return null;
const search=(at,tail,head,needUnlocked,out)=>{
const rem=remaining-(head.length?head[0].at:0);
const minPads=Math.max(rem===0?0:1,least-metalCount-head.length),slots=rem===0?0:padSlots-head.length;
if(minPads>slots)return out;
const full=()=>solverFast&&solverCaps.metal&&solverCaps.metal(out.length);
for(let depth=minPads;depth<=slots&&!full();depth++)walkSolverATCombos(at,rem,depth,combo=>{
if((!needUnlocked||combo.some(p=>needUnlocked.has(p.id)))&&(!solverFast||canMetalChipsKill([...head,...combo],metalHPs)))out.push([...head,...combo,...tail]);
},full);
return out;
};
return{remaining,padSlots,search};
}
function solveBattleCombo(bat,monCount,maxSlots,hexId,fieldShape){
if(bat<=0)return[];
const shape=fieldShape||{},plan=prepareSolverComboSearch(bat,monCount,maxSlots,hexId,shape);
if(!plan)return[];
const{search,depths,useScreen,opts}=plan,results=[];
if(shape.priority&&opts.chips&&opts.chips.finalHit){
const limit=opts.chips.limit;
const values=search.variants.map(v=>{
if(!(v.at>0)||isSolverNonDamageRemoval(v))return 0;
let p=solverMinimumDamageBound(v,hexId,null,undefined,true).chip;
if(!v.needle&&(!v.equip||WEAPON_META[v.equip]&&WEAPON_META[v.equip].generic)){
for(const o of getSkillEquipOpts(v.id,hexId))p=Math.min(p,solverMinimumDamageBound({...v,...o},hexId,null,undefined,true).chip);
}
return p;
});
let live=false;
walkSolverATCombos(search,bat,maxSlots,()=>{live=true;},()=>live,undefined,{removal:opts.removal,chips:{values,limit}},undefined,true);
if(!live){shape.priority.deferred|=1<<maxSlots;return results;}
}
const quota=solverFast&&solverCaps.combo&&solverCaps.combo(useScreen),single=!!shape.walk&&maxSlots+(shape.keep?1:0)<=SOLVER_ROUND_SIZE;
for(const depth of depths){
const sinks=[[],[]];
walkSolverATCombos(search,bat,depth,(combo,state,pair)=>{
const lane=+!!pair,sink=sinks[lane];
if(quota)quota.count(lane);
const kept=shape.keep?shape.keep(combo):combo.slice();
if(kept)sink.push(kept);
},pair=>pair&&single||quota&&quota.full(sinks,+!!pair),undefined,opts,shape.lateOnly?'late':shape.plain||undefined,!!shape.walk||!shape.keep,shape.party);
for(const sink of sinks)for(const c of sink)results.push(c);
}
return results;
}
function solveMetalComboOrders(bat,monCount,maxSlots,metalCount,metalHPs,excludedPads,hexId,supPads,relaxPads,phaseBGroupCounts,minCount,least,onlyLead){
if(hexId&&!isMetalHex(hexId))return[];
metalCount=metalCount||monCount;
const plan=prepareSolverMetalSearch(bat,maxSlots,metalCount,least,metalHPs,onlyLead);
if(!plan)return[];
const{remaining,padSlots,search}=plan,withSups=monCount>metalCount;
let orders=[];
if(!onlyLead){
const tail=Array(metalCount).fill(ACT_ISSEN);
if(remaining===0)return tail.length>=least?[tail]:[];
const relax=relaxPads&&relaxPads!==excludedPads?relaxPads:null;
const prepare=pool=>buildSolverATSearch({variants:pool,late:pool.length},remaining,padSlots);
const pads=prepare(solverMetalPadForms(excludedPads,withSups)),padsRelax=relax&&prepare(solverMetalPadForms(relax,withSups));
const unlocked=relax&&excludedPads?new Set([...excludedPads].filter(id=>!relax.has(id))):null;
const results=search(pads,tail,[],false,[]);
const relaxRes=padsRelax?search(padsRelax,tail,[],unlocked,[]):[];
const strict=relax||excludedPads,soft=strict&&strict.soft,open=soft&&new Set([...strict].filter(id=>!soft.has(id)));
const softRes=open&&open.size?search(prepare(solverMetalPadForms(soft,withSups)),tail,[],open,[]):[];
const supRes=[],softSup=[];
if(supPads&&padSlots>=1)for(const[list,out]of[[supPads,supRes],[supPads.soft||[],softSup]]){
for(const sp of list){
if(sp.at>remaining)continue;
search(padsRelax||pads,tail,[sp],false,out);
if(solverFast&&solverCaps.metal&&solverCaps.metal(out.length))break;
}
out.sort(solverOrder.length);
}
orders=results.concat(relaxRes,supRes,softRes,softSup);
}
if(isMetalHex(hexId)&&withSups&&remaining>0&&padSlots>=1){
const head=Array(metalCount).fill({...ACT_ISSEN,metalFirst:true}),others=monCount-metalCount;
const groupCounts=Array.isArray(phaseBGroupCounts)?phaseBGroupCounts:_solverGroupCounts&&_solverGroupCounts.map((n,gi)=>gi===0?0:n);
for(const combo of solveBattleCombo(remaining,Math.max(1,minCount-metalCount),padSlots,null,{groupCounts,fieldTotal:others,maxMonCount:others,least:Math.max(1,least-metalCount)})){
if(combo.every(v=>!(_actionPri(v)>0)&&!isMetalExecutionAction(v)))orders.push([...head,...combo]);
}
}
return orders;
}
function solverPermutationChoices(rest,tails,moved,free,late,lead,first){
let choices=moved===free?rest&-rest:rest;
if(lead&rest&&late)choices&=first&rest?first:lead;
return moved===free&&tails>=choices?0:choices;
}
function forEachSolverAssignment(combo,chars,visitor,field){
const N=chars.length,n=combo.length,{locks,pri}=solverFast?solverSavedSlots(combo):solverSlotRules(combo),swap=combo.findIndex(v=>v.priSwap);
const fixed=!combo.some(solverEggSource),lead=combo.some(v=>v.priSwap||weaponMetaValue(v.equip,'pri')),pick=[];
const solo=!solverMultiPlayerEnabled();
if(solo&&isMultiTargetOnly(combo,null))return false;
const tie=combo.map((v,k)=>{const id=solo?solverOnceId(v):undefined;return id===undefined?-1:combo.findIndex((u,j)=>j<k&&(lookupSkill(u.id)||0).id===id);});
const limit=solverFast&&solverAssignmentLimit(n,N,pri);
let stopped=false,cut=n;
const walk=(state,alive)=>{
const k=pick.length;
if(swap>=0&&k===Math.min(n,solverRoundStart(swap)+SOLVER_ROUND_SIZE)&&!solverWeaponPurposeOK(combo[swap],null,[],null,pick,swap))return;
if(k===n){
const last=visitor(pick.slice());
if(last===true)stopped=true;
else if(solverFast)cut=solverAssignmentCut(last,n,fixed,lead);
return;
}
const first=k%SOLVER_ROUND_SIZE&&pri[k]===pri[k-1]?pick[k-1]+1:0;
for(let i=first,upper=solverFast?limit>>(3*k)&7:N;i<upper&&!stopped;i++){
const next=tie[k]>=0&&i!==pick[tie[k]]?-1:solverActorSlotOK(k,i,chars[i].job,locks,pri,state);
if(next<0)continue;
let reach=alive;
if(solverFast&&field&&k>=field.fixed){
reach=solverAssignmentReach(field,k,i,alive,n);
if(!reach){field.cut=true;continue;}
}
pick.push(i);walk(next,reach);pick.pop();
if(cut<k)break;
cut=n;
}
};
walk(0,field&&field.start);
return stopped;
}
function solverNoAssignment(search){return{rating:null,assign:null,eggAssign:null};}
function solverFinisherOrders(combo,ends,fin,visit){
const idOf=v=>solverFast?_solverVariantSegs.get(v).id:solverComboActionSignature([v],true);
outer:for(let i=fin-1;i>=0;i--){
if(!(ends>>i&1))continue;
const v=combo[i],id=idOf(v);
for(let j=i+1;j<=fin;j++)if(combo[j].at>0&&idOf(combo[j])===id)continue outer;
const nc=combo.slice();
let dst=i;
for(let j=i+1;j<=fin;j++)if(combo[j].at>0){nc[dst]=combo[j];dst=j;}
nc[fin]=v;
if(visit(nc))return{done:true};
}
return null;
}
function permuteComboSlots(combo,search,tensionMul,fourceEls,visit,metal,work,evaluate){
const mixed=solverFieldMetal&&!visit&&combo.length>SOLVER_ROUND_SIZE&&_solverGoldState.walk.planType==='kill_all'&&search.targets.some(t=>!isMetalHex(t.hex));
if(solverFast&&(!metal||mixed)&&!visit&&solverPartyCannotClear(combo,search,tensionMul,fourceEls))return{combo,impossible:true,best:solverNoAssignment(search)};
const metalCompanions=!metal&&solverFieldMetal&&solverMetalCompanionCount()>0;
const hasPriority=combo.some(_actionPri),singlePlayer=!solverMultiPlayerEnabled();
const prepared=solverFast&&solverAssignmentField(combo,search,tensionMul,fourceEls,visit,metal,mixed,hasPriority);
const field=prepared||search.field;
const fin=solverFinalActionIndex(combo,true),ends=visit&&search.endings;
if(ends&&!hasPriority&&combo.every((v,i)=>!(v.at>0)||ends===(1<<i)||actionAtUnstable(v,0,0)))return solverFinisherOrders(combo,ends,fin,visit);
const clear=solverFast&&solverExcludedFinishers(combo,ends,fin,visit&&!metal&&search.targets);
const evalFn=(nc,prev)=>{
if(metal&&visit)return visit(nc,prepared)?{done:true}:prev;
if((clear?clear.has(nc[fin]):ends&&!(ends>>combo.indexOf(nc[fin])&1))||hasPriority&&!(field&&field.shift>=0)&&!priOrderOK(nc))return prev;
if(visit)return{done:visit(nc,field)};
if(singlePlayer&&isMultiTargetOnly(nc,null))return prev;
return evaluate(nc,prev,field&&field.actors?field:null);
};
const slots=solverIndicesOf(combo,metal?v=>v.at>0&&!isMetalExecutionAction(v):v=>v.at>0);
let result=null;
if(slots.length>1){
const chars=visit?null:search.chars,frontiers=!solverFast||visit?null:solverAssignmentFrontiers(search);
const blocked=!metal&&!visit&&search.blocked&&search.blocked[+(combo[combo.length-1].id===SKILL_ID.みのがす)];
const free=visit&&!metal&&!search.chars&&search.targets?groupTotal(search.targets)-combo.some(v=>isSolverNonDamageRemoval(v)):-1;
const solo=!visit&&search.lone&&search.soloPath;
const long=slots.length>5;
let before=metalCompanions&&solverMetalExecutionsLast(combo,slots);
if(!chars&&!field&&before===(1<<(slots.length-1))-1&&slots[slots.length-1]===combo.length-1){slots.pop();before=0;}
const cur=[],random=(long||chars)&&combo.map(solverRandomLast);
const finish=chars&&combo[combo.length-1].id!==SKILL_ID.みのがす?solverRaceMulIndex(combo):-1;
const pri=(long||chars)&&combo.map(_actionPri);
const duplicates=solverEquivalentSlots(combo,null,[],[],slots,metal,chars&&pri),{lead,first}=duplicates;
const prefix=solverFast&&solverPermutationPrefix(combo,slots,cur,chars,pri,frontiers,blocked,field);
const actors=field&&field.actors,route=field&&!actors&&slots.length===combo.length;
const walk=(rest,tails,moved,alive,chip=0,total=0)=>{
if(prefix&&(alive=prefix(alive))===undefined)return;
if(!rest){
const nc=combo.slice();
for(let k=0;k<slots.length;k++)nc[slots[k]]=combo[cur[k]];
result=evalFn(nc,result);
return;
}
const pos=slots[cur.length],prev=slots[cur.length-1],next=pos+1;
const choices=solverPermutationChoices(rest,tails,moved,free,pos>=solverRoundStart(combo.length-1),lead,first);
for(let todo=rest&before?choices&before:choices;todo&&!(result&&result.done);){
const bit=todo&-todo,i=31-Math.clz32(bit),source=slots[i];
todo^=bit;
if(rest&duplicates[i]||random&&pos<combo.length-1&&(source===finish||random[source]||chars&&combo[source].earlyKill))continue;
if((long||chars)&&!(actors&&field.shift>=0)){
if(pos%SOLVER_ROUND_SIZE&&pri[prev===pos-1?cur[cur.length-1]:pos-1]<pri[source])continue;
if(next<combo.length&&next%SOLVER_ROUND_SIZE&&slots[cur.length+1]!==next&&pri[next]>pri[source])continue;
}
let reach=actors?alive:0;
if(solverFast&&route&&!(reach=solverPermutationRoute(field,combo[source],alive,next,combo.length)))continue;
let spent=chip,damage=total;
if(solverFast&&solo&&solo.combo===combo){
if(!solverPermutationBounds(solo,source,pos,chars.length,combo.length,chip,total))continue;
spent=solo.spent;damage=solo.damage;
}
cur.push(source);
const higher=tails&-bit;
walk(rest^bit,free>=0?(tails^(higher&-higher))|bit:0,moved+(higher?1:0),reach,spent,damage);
cur.pop();
}
};
walk((1<<slots.length)-1,0,0,route||actors?1<<field.full:0);
}
if(visit){
if(!metal&&!metalCompanions&&!result&&!search.field&&!search.chars)visit(combo);
}else if(!result&&prepared&&(!metal||prepared.mercy<0)&&!work.pending&&
!(raceMulKills&&raceMulKills.c===combo&&combo[combo.length-1].id===SKILL_ID.みのがす&&!work.originalOrder))return{combo,best:solverNoAssignment(search)};
return result;
}
function checkSolverDamage(combo,hexId,mon,killTargets,tensionMul,fourceEls,outInfo,assign,forcedEggAssign,evaluationChars,evaluation){
const phase=_solverGoldState&&_solverGoldState.mode;
if(phase==='partial'&&combo[combo.length-1].id!==SKILL_ID.みのがす||phase==='main'&&solverMercyIndex(combo)<0)return null;
const early=(incomplete=false)=>{
if(incomplete)_solverSearchIncomplete=true;
if(outInfo)outInfo.actualAT=undefined;
return null;
};
if(!solverMultiPlayerEnabled()&&isMultiTargetOnly(combo,assign))return early();
const chars=evaluationChars||readCharStatsFromDom();
if(!mon)return null;
tensionMul=tensionMul||1;
if(!killTargets||!killTargets.length)killTargets=[{hex:hexId,count:1,death:MONSTER_DB[hexId].s[12]}];
const field=buildSimInstances(killTargets,true),{instances,metalMainBattle,uniqueHexes}=field,total=instances.length;
if(!total)return null;
const inlineFource=findInlineFource(combo),fourceCI=inlineFource?combo.indexOf(inlineFource):-1;
const effectiveFEls=getFourceEls(inlineFource,fourceEls),hasFource=effectiveFEls&&effectiveFEls.length>0;
const skillDmg=[],eggCIs=[];
let finIdx=-1;
for(let ci=0;ci<combo.length;ci++){
const action=combo[ci],sk=lookupSkill(action.id);
if(!sk||!Array.isArray(sk.at)||sk.at.length!==2||!sk.at.every(n=>Number.isInteger(n)&&n>=0))return early(true);
if(!Number.isInteger(action.at)||action.at<0)return early();
const hits=SolverActionGate.hits(action),tgt=SolverActionGate.targetKind(sk);
const fullHits=isHitBased(sk)?sk.hitRange?sk.hitRange.normalMin:getEquipHitCount(sk,action.equip||solverDefaultEquip(sk)):1;
if(!Number.isInteger(fullHits)||fullHits<1||action.hits!=null&&(!Number.isInteger(action.hits)||action.hits<0)||(action.earlyKill?hits>=fullHits:hits!==fullHits))return early();
if(action.at>0)finIdx=ci;
if(solverEggSource(action))eggCIs.push(ci);
const actor=actorAt(chars,assign,ci);
skillDmg.push({sk,tgt,hits,actor,execute:solverFieldMetal&&isMetalExecutionAction(action),numeric:!isSolverNonDamageRemoval(action),random:isSolverRandomTargetSkill(sk),metalAction:solverFieldMetal&&isMetalActionSkill(action),antiBlock:solverActionAntiBlock(action,sk),orders:null,positional:false,decay:false});
}
const ordersOf=solverReplayOrders(skillDmg,combo,uniqueHexes,total,hasFource?effectiveFEls:null,evaluation,assign);
const raceMul=solverRaceMulIndex(combo,true);
if(raceMul===null)return null;
const blockRule=solverBlockRuleEnabled(),lastCI=skillDmg.length-1,mercyFinal=lastCI>=0&&combo[lastCI].id===SKILL_ID.みのがす;
const{route,leaveAll,barrel,common}=solverReplayPlan(phase,combo,skillDmg,lastCI,mercyFinal,killTargets,total,hasFource,eggCIs,tensionMul,evaluation,assign);
const eggEligibleCIs=eggCIs.length||tensionMul>1?solverIndicesOf(combo,(v,ci)=>v.at>0&&(!route||ci>=route.stay)&&(ci===lastCI||total>1)&&solverEggCanBenefit(v,instances,ordersOf(ci)[0][hasFource&&(!inlineFource||ci>fourceCI)?'dmgF':'dmg'],null,ci!==lastCI)):[];
const externalAssign=!eggCIs.length&&tensionMul>1&&eggEligibleCIs.includes(lastCI)?{[lastCI]:tensionMul}:null;
const roundCost=solverRoundCost(combo,total,true);
const orangeStart=run=>run.reason==='uncertain'&&run.rejectAt===lastCI&&!mercyFinal&&!solverGoldFound();
const raceMulBars=(ci,kills,alone)=>mercyFinal&&raceMul>=0&&(kills?ci>raceMul:alone&&ci===raceMul);
const tableOf=(sd,i,on)=>sd.orders[Math.min(i,sd.orders.length-1)][on?'dmgF':'dmg'];
const stepOf=(target,sd,ci,i,on,mul,lv,benefited,index)=>{
const table=tableOf(sd,i,on);
const row=table[target.hex];
const t=solverReplayDamage(sd,target.hex,row,on?effectiveFEls:null,mul,lv);
if(benefited&&inlineFource&&on&&table!==tableOf(sd,i,false)&&solverEggCanBenefit(combo[ci],[target],table,1)){
const base=tableOf(sd,i,false)[target.hex];
const off=solverReplayDamage(sd,target.hex,base,null,mul,lv);
if(t.min>off.min||t.max>off.max)benefited.push(index);
}
const step=SolverActionGate.step(target,sd.hits,t.min,t.max,t.head);
step.damage=t.min;step.high=t.max;step.low=t.min;
return step;
};
const prefixEnd=_solverGoldState&&_solverGoldState.walk?solverMercyIndex(combo,_solverGoldState.walk):-1;
const stepReason=(ci,target,step,mainKilled,ahead)=>{
if(route&&ci<route.stay&&step&&step.dead)return'round_removal';
if(leaveAll&&target.groupIdx&&(!step||step.dead))return'mercy_chip';
if(ci<prefixEnd&&(!step||step.dead||step.uncertain))return'mercy_chip';
const reason=SolverActionGate.hitRejectReason(instances[target.index],step&&step.damage,combo[ci],skillDmg[ci],step,mainKilled);
if(reason)return reason;
if(step&&step.uncertain&&!(ahead&&orangeStart({reason:'uncertain',rejectAt:ci})))return'uncertain';
if(ahead&&raceMulBars(ci,!!step.dead&&target.groupIdx===0,ahead.solo))return'race_mul_kill';
if(ahead&&step.dead&&ahead.left===1&&ci<lastCI)return'earlyclear';
return null;
};
const describe=!!(outInfo||evaluation)&&!(evaluation&&evaluation.pairs)&&!(outInfo&&outInfo.record&&!outInfo.record.open),captureActions=evaluation&&evaluation.captureActions,traced=evaluation&&evaluation.trace;
const shaky=evaluation&&evaluation.runs?skillDmg.map((sd,ci)=>sd.numeric&&actionAtUnstable(combo[ci],0,1)):null;
const fates=solverFast&&shaky&&(evaluation&&evaluation.fates||skillDmg.map(()=>[]));
let choices;
const inspect=!!(evaluation&&evaluation.inspectActions);
const repeats=solverFast&&solverRepeatedHits(combo,skillDmg,lastCI,inspect,total,eggCIs,tensionMul,hasFource);
const actions=run=>{
const tape=run.tape,rows=[],field=instances.map((t,index)=>({index,hex:t.hex,groupIdx:t.groupIdx,hp:t.hp,hpLow:t.hpLow,alive:true}));
for(let p=0;p<tape.length;){
const ci=tape[p++],count=tape[p++],targets=[],mercy=combo[ci].id===SKILL_ID.みのがす;
let misses=0;
for(let j=0;j<count;j++){
const index=tape[p++],hp=tape[p++],hpLow=tape[p++],miss=tape[p++],t=field[index];
const outcome=mercy?'removed':hp<=0?'ko':hpLow<=0?'possible':'alive';
const hit={index,groupIdx:t.groupIdx,hex:t.hex,outcome,hpBefore:t.hp,hpLowBefore:t.hpLow,hp:outcome==='ko'?0:hp,hpLow:outcome==='ko'?0:hpLow};
if(miss){hit.miss=true;misses++;}
targets.push(hit);
if(mercy||outcome==='ko')field[index]=null;
else if(hp!==t.hp||hpLow!==t.hpLow)field[index]={index,hex:t.hex,groupIdx:t.groupIdx,hp,hpLow,alive:true};
}
const row={ci,kind:mercy?'mercy':'damage',at:combo[ci].at,targets,remaining:field.filter(Boolean)};
if(!mercy)row.hitCount=count-misses;
if(misses)row.miss=count===misses?'all':'partial';
rows.push(row);
}
return rows;
};
const play=(eggAssign,fork,forks)=>{
const row=solverFast&&common&&!fork&&solverReplayPrefix(common,lastCI,mercyFinal,raceMul,shaky,inspect,barrel,combo,skillDmg,forks);
let ci=solverFast&&fork?fork.ci:0,saved;
if(row){
if(row.failed)return row.failed;
ci=row.ci;saved=row.saved;
}
const s=solverReplayState(saved,fork,common,instances,eggAssign,inlineFource,hasFource,describe,inspect,traced);
const{sim,numericKills,eggBenefited,fourceBenefited,trace}=s;
const tape=s.tape;
const done=(rejectAt,reason,allDead=false)=>{
const run={allDead,possible:!!s.possible,rejectAt,reason,tape,actualAT:s.actualAT,trace,r1Removal:s.r1Removal,lastMainKill:s.lastMainKill,fallbackKind:s.fallbackKind};
if(reason==='at_unknown')_solverSearchIncomplete=true;
else if(row)row.fail(run);
return run;
};
for(;ci<skillDmg.length;ci++){
if(row)row.next(s,ci);
const sd=skillDmg[ci],sk=sd.sk,action=combo[ci];
const alive=solverReplayAlive(s,ci,lastCI,sd,route);
if(!alive)return done(lastCI,'not_clear');
if(!alive.length)return done(ci,'earlyclear');
if(action.id===SKILL_ID.みのがす||SolverActionGate.ally.includes(sd.tgt)){
if(sk.at[1]!==0)return done(ci,'at_unknown');
if(action.at!==sk.at[0])return done(ci,'at_mismatch');
s.actualAT+=sk.at[0];
}
if(action.id===SKILL_ID.みのがす){
if(!s.mainKilled&&solverMercyCanRemove(instances[0],maxCharLv(chars)))return done(ci,'mercymain');
let removed=0;
const casterLv=actorLv(chars,assign,ci);
const pos=tape&&tape.length;
if(tape)tape.push(ci,0);
let companionRemoved=false;
for(const inst of alive){
if(!solverMercyCanRemove(inst,casterLv))continue;
removed++;
if(inst.groupIdx>0)companionRemoved=true;
if(tape)tape.push(inst.index,inst.hp,inst.hpLow,0);
(solverFast?solverWritableTarget(s,inst):inst).alive=false;
}
if(!removed)return done(ci,'mercy_lv');
s.allAlive=false;
if(ci===combo.length-1&&s.companionKilled&&companionRemoved)s.fallbackKind='partial-mercy';
if(ci<SOLVER_ROUND_SIZE)s.r1Removal=true;
if(tape)tape[pos+1]=removed;
continue;
}
if(solverEggSource(action))continue;
if(inlineFource&&action.id===inlineFource.id&&!s.fourceOn){s.fourceOn=true;continue;}
if(!solverFast||!sd.orders)ordersOf(ci,sd);
const on=s.fourceOn,mul=eggAssign&&eggAssign[ci]||1,lv=mul>1?actorLv(chars,assign,ci):99;
const numericAction=sd.numeric;
let picked;
if(solverFast&&fork&&ci===fork.ci)picked={targets:fork.option.map(i=>sim[i]),reason:null};
else{
picked=SolverActionGate.targets(alive,action,sd,sd.positional);
if(picked.options&&picked.options.length>1){
if(!choices)choices=solverReplayChoices(combo,skillDmg,blockRule,assign,tableOf,stepOf,stepReason,lastCI,hasFource,inlineFource,fourceCI,ordersOf,effectiveFEls,barrel);
picked=choices(picked,ci,sd,on,mul,lv,alive,s,forks,fork);
}
}
if(picked.reason)return done(ci,picked.reason);
const targets=picked.targets;
let indices,mask=0;
if(trace||mul>1){
mask=solverAimMask(total,targets);
indices=solverFast?solverAimIndices(field,mask,targets):targets.map(t=>t.index);
}
if(metalMainBattle&&action.tgtGroup!==undefined&&sd.tgt==='S'&&!action.supTarget)return done(ci,'retarget');
const blocked=blockRule&&!sd.antiBlock&&targets.some(t=>MONSTER_DB[t.hex].s[4]>0)?sd.tgt!=='A'?'blocked_target':'blocked_at':null;
if(blocked)return done(ci,blocked);
if(trace&&shaky)trace.push({ci,fourceOn:on,targets:indices,steps:[],pre:shaky[ci]?2:1,head:mask?ci<<SOLVER_MAX_ACTIONS|mask:ci+':'+indices.join(',')});
const weaponRequirements=trace?[]:null;
if(!solverWeaponPurposeOK(combo[ci],sd.sk,targets,tableOf,assign,ci,weaponRequirements,sd,on))return done(ci,'weapon_idle');
let misses=0;
if(numericAction)for(let i=0;i<targets.length;i++){
const row=tableOf(sd,i,on)[targets[i].hex];
if(!row||!row.hit||!Number.isFinite(row.min)||!Number.isFinite(row.max)||row.min<0||row.max<row.min)return done(ci,'at_unknown');
if(row.min===0&&row.max===0)misses++;
else if(actionAtUnstable(action,row.min,row.max))return done(ci,'at_unstable');
}
const err=SolverActionGate.atError(action,sk,targets.length,misses);
if(err)return done(ci,err);
s.actualAT+=action.at;
if(action.aoeK!==undefined&&action.aoeK!==targets.length-misses)return done(ci,'aoeK');
if(mul>1){
const benefited=indices.filter((index,i)=>solverEggCanBenefit(action,[sim[index]],tableOf(sd,i,on)));
if(!benefited.length)return done(ci,'no_egg_damage');
eggBenefited.push(benefited);
}
if(tape)tape.push(ci,targets.length);
const traceRow=trace?{ci,fourceOn:on,targets:indices,steps:[]}:null;
if(traceRow&&weaponRequirements.length)traceRow.weaponRequirements=weaponRequirements;
const ahead=traceRow&&shaky&&{solo:targets.length===1,left:alive.length};
if(traceRow)trace.push(traceRow);
for(let i=0;i<targets.length;i++){
const index=indices?indices[i]:targets[i].index;
let target=sim[index],down;
if(sd.execute){
if(!isMetalHex(target.hex))return done(ci,'non_metal_issen');
if(tape)tape.push(index,0,0,0);
if(traceRow)traceRow.steps.push({index,execute:true});
const reason=stepReason(ci,target,null,s.mainKilled);
if(reason)return done(ci,reason);
if(solverFast)target=solverWritableTarget(s,target);
down=metalExecuteInst(target);
}else{
const step=stepOf(target,sd,ci,i,on,mul,lv,fourceBenefited,index);
if(tape)tape.push(index,step.hp,step.hpLow,+(numericAction&&step.damage===0&&tableOf(sd,i,on)[target.hex].max===0));
if(traceRow){
const damage=tableOf(sd,i,on)[target.hex],entry={index,dead:step.dead,live:!!(damage&&damage.hit&&damage.hit.min>0)};
if((step.dead||step.uncertain)&&numericAction)entry.killFloor=target.killFloor;
if(ahead)entry.fate=solverReplayFates(fates,ci,index,ahead,target,s.mainKilled,stepReason);
traceRow.steps.push(entry);
}
let reason=stepReason(ci,target,step,s.mainKilled);
if(reason==='uncertain'&&ci===lastCI&&!mercyFinal){
if(target.groupIdx===0)s.lastMainKill=ci;
if(alive.length!==targets.length||s.possible)return done(ci,'not_clear');
if(solverOrangeOpen()){
s.possible=true;
step.dead=true;step.uncertain=false;step.damage=step.high;step.hp=step.hpLow;
reason=stepReason(ci,target,step,s.mainKilled);
}else if(!solverGoldFound()){
for(let j=i+1;j<targets.length;j++){
const h=stepOf(targets[j],sd,ci,j,on,mul,lv);
if(!h.dead)return done(ci,'not_clear');
if(tape)tape.push(indices?indices[j]:targets[j].index,h.hp,h.hpLow,+(numericAction&&h.damage===0&&tableOf(sd,j,on)[targets[j].hex].max===0));
}
}
}
if(reason)return done(ci,reason);
if(step.dead&&target.groupIdx===0&&s.weakKill<0&&!solverKillerFormOK(action,target.hex,sd.actor&&sd.actor.stats))s.weakKill=ci;
if(solverFast)target=solverWritableTarget(s,target);
SolverActionGate.commit(target,step);target.top-=step.low;target.hist|=(1+Math.min(i,sd.orders.length-1))<<(3*ci);
if(numericKills&&step.dead&&numericAction)numericKills.push(index);
down=step.dead&&target.groupIdx===0;
}
if(!target.alive){if(ci<SOLVER_ROUND_SIZE)s.r1Removal=true;if(route)s.mask=(s.allAlive?route.full:s.mask)&~(1<<index);s.allAlive=false;if(target.groupIdx>0)s.companionKilled=true;}
if(down){if(raceMulBars(ci,true))return done(ci,'race_mul_kill');s.mainKilled=true;s.lastMainKill=ci;}
}
if(solverFast&&repeats&&solverRepeatedTarget(repeats,forks,ci,targets[0].index,s,true,mul)===null)return null;
if(s.lastMainKill!==ci){
if(mul>1&&ci!==lastCI)return done(ci,'egg_chip');
if(raceMulBars(ci,false,true))return done(ci,'race_mul_kill');
}
}
if(s.weakKill>=0)return done(s.weakKill,'weak_killer');
if(eggBenefited)for(const list of eggBenefited)if(!list.some(t=>numericKills.includes(t)))return done(combo.length-1,'no_egg_damage_goal');
if(inlineFource&&!fourceBenefited.some(t=>numericKills.includes(t)))return done(combo.length-1,'no_fource_damage_goal');
return done(-1,null,sim.every(i=>!i.alive));
};
const runs=evaluation&&evaluation.runs,trace=evaluation&&evaluation.trace;
if(runs)runs.shaky=shaky;
const allocations=buildSolverEggAssignments(combo,{dmgCIs:eggEligibleCIs,assign,chars,eggCIs,forcedAssign:eggCIs.length||forcedEggAssign!==undefined?forcedEggAssign:externalAssign,eggTargets:evaluation&&evaluation.eggTargets});
const assigns=allocations.map(row=>row.eggAssign);
const fits=run=>(!mercyFinal||SolverActionGate.mercyPhaseOK(phase,run.fallbackKind))&&
(!evaluation||(evaluation.bat===undefined||solverBatFits(run,evaluation.bat,roundCost))&&(!evaluation.accept||evaluation.accept(run,actions)));
const minRuns=[],minOf=solverReplayRuns(minRuns,assigns,play,repeats);
const orange=!!evaluation&&solverOrangeOpen();
let best=null;
goldSearch:for(let i=0;i<assigns.length;i++){
const assign=assigns[i],lows=minOf(i);
const compareEggs=mercyFinal&&assign;
for(let a=0;a<lows.length||lows.more();a++){
const r=lows[a];
if(!r.allDead||r.rejectAt>=0)continue;
if(r.possible){
if(orange&&!best&&fits(r))best={rating:'orange',index:i,low:r};
if(best&&outInfo&&outInfo.orangeOnly)break goldSearch;
continue;
}
if(outInfo&&outInfo.orangeOnly)continue;
const k=r.lastMainKill;
if(compareEggs&&k>=0){
const preferred=solverPreferredEggs(lows,assigns,i,k);
if(preferred)for(const index of preferred){
const others=minOf(index);
for(let b=0;b<others.length||others.more();b++){
const low=others[b];
if(low.allDead&&low.rejectAt<0&&low.lastMainKill===k&&fits(low)){best={rating:'gold',index,low};break goldSearch;}
}
}
}
if(fits(r)){best={rating:'gold',index:i,low:r};break goldSearch;}
}
}
const visitedRuns=solverVisitedRuns(minRuns,combo);
const rating=best?best.rating:null,rejected=visitedRuns[0];
if(best&&evaluation&&evaluation.pairs)for(let i=0;i<assigns.length;i++){
const lows=minOf(i);
while(lows.more());
for(const low of lows)if(low.allDead&&low.rejectAt<0&&low.possible===best.low.possible&&fits(low))evaluation.pairs.push(low.trace.filter(row=>!row.pre));
}
if(runs){
minRuns.forEach((list,alloc)=>{
for(const r of list)runs.push({egg:assigns[alloc],trace:r.trace,rejectAt:r.rejectAt,fource:r.reason==='no_fource_damage_goal',open:orangeStart(r)&&fits(r)});
});
}
if(trace){
trace.length=0;
const run=best?best.low:rejected;
if(run&&run.trace)for(const row of run.trace)if(!row.pre)trace.push(row);
}
if(outInfo){
if(best&&assigns[best.index])outInfo.eggAssign=assigns[best.index];
if(best&&allocations[best.index].eggTargets)outInfo.eggTargets=allocations[best.index].eggTargets;
const record=outInfo.record;
if(record){
if(best&&record.open){
record.tape=best.low.tape;
if(!record.actions){record.actions=actions;record.signature=run=>solverReplaySignature(run,combo,instances,inlineFource,skillDmg);}
if(best.low.actionResults)outInfo.actionResults=best.low.actionResults;
}
}else{
outInfo.pathSig=best&&describe?solverReplaySignature(best.low,combo,instances,inlineFource,skillDmg):'';
if(captureActions)outInfo.actionResults=best?(best.low.actionResults||actions(best.low)):[];
}
outInfo.r1Removal=best?best.low.r1Removal:false;
outInfo.actualAT=best?best.low.actualAT:rejected?rejected.actualAT:undefined;
outInfo.fallbackKind=best&&best.rating==='gold'?best.low.fallbackKind:undefined;
outInfo.finIdx=finIdx;
if(best)outInfo.rejectLast=outInfo.reachLast=Infinity;
else if(visitedRuns){
let last=-1,reach=-1;
for(const{rejectAt,reason}of visitedRuns){
const at=rejectAt<0?Infinity:rejectAt;
last=Math.max(last,at);reach=Math.max(reach,reason==='earlyclear'?at-1:at);
}
outInfo.rejectLast=last;outInfo.reachLast=reach;
}
}
if(evaluation&&!best&&!mercyFinal&&!orange&&!solverGoldFound()&&outInfo)outInfo.maybeOrange=visitedRuns.some(r=>orangeStart(r)&&fits(r));
return rating;
}
function verifySolverConditionParty(combo,targets,hexId,bat,party,assign,tensionMul,fourceEls,forcedEggAssign,captureActions,diagnostic,evaluatedRating,eggTargets){
if(!combo.length||combo.length>SOLVER_MAX_ACTIONS||!priOrderOK(combo)||!solverMultiPlayerEnabled()&&isMultiTargetOnly(combo,assign))return null;
if(!assign||assign.length!==combo.length||!party||party.length!==SOLVER_ROUND_SIZE)return null;
if(!solverConditionPartyDomainOK(party))return null;
const{locks,pri}=solverFast?solverSavedSlots(combo):solverSlotRules(combo);
let state=0;
for(let ci=0;ci<combo.length;ci++){
const actor=assign[ci];
if(!Number.isInteger(actor)||actor<0||actor>=party.length)return null;
state=solverActorSlotOK(ci,actor,party[actor].job,locks,pri,state);
if(state<0)return null;
}
if(!solverEarlyStopStructureOK(combo))return null;
if(solverFinalActionIndex(combo)===undefined)return null;
const mon=MONSTER_DB[hexId],out=diagnostic||{};
const total=targets&&targets.length?groupTotal(targets):1;
const trace=out.trace||(out.runs?[]:null);
const rating=evaluatedRating===undefined?checkSolverDamage(combo,hexId,mon,targets,
tensionMul,fourceEls,out,assign,forcedEggAssign,party,
{captureActions:captureActions||!!out.accept,inspectActions:!!out.accept,eggTargets,bat,runs:out.runs,trace,pairs:out.pairs,neutral:out.neutral,fates:out.fates,
accept:(run,actions)=>(!out.accept||out.accept(solverFast?run.actionResults||(run.actionResults=actions(run)):actions(run)))&&(!('kind'in out)||run.fallbackKind===out.kind)}):evaluatedRating;
if(!rating)return null;
const cost=solverRoundCost(combo,total,out.r1Removal);
if(!Number.isInteger(out.actualAT))return null;
if(evaluatedRating!==undefined)solverNoteGold(rating);
return{rating,party,assign:assign.slice(),eggAssign:out.eggAssign||forcedEggAssign||null,eggTargets:out.eggTargets||eggTargets||{},
finIdx:out.finIdx,actualAT:out.actualAT,roundCost:cost,pathSig:out.pathSig||'',
...(out.fallbackKind?{fallbackKind:out.fallbackKind}:{}),
...(out.actionResults?{actionResults:out.actionResults}:{}),...(out.trace?{trace}:{})};
}
function solverPendingAssignments(eligible,assign){
let actors=0;
for(let ci=0;ci<assign.length;ci++)actors|=assign[ci]<<(2*ci);
if(!eligible)eligible=[];
eligible.push(actors);
return eligible;
}
function solverDeferredAssignments(state,entry,eligible){
if(!entry){state.assignments=null;return;}
if(eligible){
(state.assignments||(state.assignments=new WeakMap())).set(entry,eligible);
return;
}
const jobs=state.assignments,list=jobs&&jobs.get(entry);
if(!list||!solverOrangeOpen())return null;
jobs.delete(entry);
return list;
}
function searchSolverAssignments(search,combo,sig,tensionMul,fourceEls,accept,field){
const entry={best:null,last:-1,kills:accept?null:new Set()};
const state=_solverGoldState;
{
const{hexId,mon,targets,chars,bat}=search;
const proofOf=(value,out,assign)=>accept?value:verifySolverConditionParty(combo,targets,hexId,bat,chars,assign,tensionMul,fourceEls,out.eggAssign,true,out,value);
let eligible,proved;
if(field)field.cut=false;
const score=(assign,ids,note)=>{
const out=accept?{accept}:{},seen=new Set(),previous=raceMulKills;
raceMulKills={c:combo,k:seen};
let result;
try{
result=accept?verifySolverConditionParty(combo,targets,hexId,bat,chars,assign,tensionMul,fourceEls,undefined,true,out)
:checkSolverDamage(combo,hexId,mon,targets,tensionMul,fourceEls,out,assign,undefined,chars,{bat,captureActions:true,field});
}finally{raceMulKills=previous;}
if(note)note(ids,out.rejectLast,seen);
if(entry.kills)for(const i of seen)entry.kills.add(i);
let last=out.rejectLast;
if(out.maybeOrange){
eligible=solverPendingAssignments(eligible,assign);
if(!accept)last=Infinity;
}else if(result){
const rating=accept?result.rating:result;
if(accept)solverNoteGold(rating);
if(!entry.best||getRankOrderValue(rating)>getRankOrderValue(entry.best.rating)){
entry.best={rating,assign:accept?result.assign:assign,eggAssign:out.eggAssign||null,battleProof:null};
proved=[result,out,assign];
}
}
entry.last=Math.max(entry.last,last==null?Infinity:last);
return entry.best&&entry.best.rating==='gold'||last;
};
forEachSolverAssignment(combo,chars,solverFast?solverAssignmentMemo(search,combo,sig,tensionMul,fourceEls,field,entry,score):score,field);
if(field&&field.cut)entry.last=Infinity;
if(proved)entry.best.battleProof=proofOf(...proved);
if(!eligible||solverGoldFound()||accept&&entry.best)return entry;
solverDeferredAssignments(state,entry,eligible);
}
entry.resume=()=>{
const list=solverDeferredAssignments(state,entry);
if(list){
for(const actors of list){
const assign=combo.map((v,i)=>actors>>(i*2)&3),out={accept,orangeOnly:true};
const battleProof=verifySolverConditionParty(combo,search.targets,search.hexId,search.bat,search.chars,assign,tensionMul,fourceEls,undefined,true,out);
if(battleProof){
entry.best={rating:battleProof.rating,assign:battleProof.assign,eggAssign:battleProof.eggAssign,battleProof};
break;
}
}
}
return entry.best;
};
return entry;
}
function solverMercyTrial(mercyTrials,assignmentSearch,key,trial,killTargets,field){
let found=mercyTrials?mercyTrials.get(key):undefined;
if(found!==undefined)return found;
const gold=solverFast?solverMercyReuse(assignmentSearch,key):null;
if(gold===false)return null;
found=gold;
if(!gold&&solverCandidateStructureOK(trial,{targets:killTargets})){
if(solverFast&&field&&field.actors&&!solverMercyRoute(field,trial,assignmentSearch.chars))return null;
const result=searchSolverAssignments(assignmentSearch,trial,key,1,null,solverMercyChipPrefixOK,field);
found=result.best||(result.resume?result:null);
}
if(mercyTrials)mercyTrials.set(key,found);
return found;
}
function solverRecoverMercy({walk,mercyTrials,assignmentSearch},combo,walkOrders,prove){
if(solverMercyIndex(combo,walk)<0)return null;
const{killTargets}=walk;
const seen=new Set(),full=solverFast&&solverCaps.mercy&&solverCaps.mercy();let best=null,pending;
const visit=(order,field)=>{
for(const trial of solverMercyPlacements(order,walk)){
const key=solverComboActionSignature(trial,true);
if(seen.has(key))continue;seen.add(key);
if(full&&full())return true;
if(prove){if(prove(trial,solverMercyChipPrefixOK))return true;continue;}
const found=solverMercyTrial(mercyTrials,assignmentSearch,key,trial,killTargets,field);
if(found&&found.resume){
(pending||(pending=[])).push({combo:trial,resume:found.resume});
continue;
}
if(found&&(found.rating==='gold'||!solverGoldFound())&&(!best||getRankOrderValue(found.rating)>getRankOrderValue(best.best.rating)))best={combo:trial,best:found};
if(best&&best.best.rating==='gold')return true;
}
return false;
};
if(!visit(combo)){
if(walkOrders)walkOrders(visit);
else findBestOrderedAssignment(combo,assignmentSearch,1,null,null,visit);
}
if(best||!pending)return best;
return{resume:()=>solverResumeFirst(pending)};
}
function solverAssignmentResult(combo,search,tensionMul,fourceEls,field,goldOnly){
const row=solverFast?solverIndexedAssignment(combo,search,tensionMul,fourceEls,field,goldOnly):
solverCandidateStructureOK(combo,{targets:search.targets,chars:search.chars})&&searchSolverAssignments(search,combo,null,tensionMul,fourceEls);
if(!row)return null;
if(raceMulKills&&raceMulKills.c===combo)for(const ci of row.kills)raceMulKills.k.add(ci);
return row.best||row.resume?row:null;
}
function solverBoostOrder(combo,hexId,tier,buff,req,canFilter,singleNonMetal){
if(canFilter||!singleNonMetal)return combo;
const boostReq=calcSolverMinStat(combo,hexId,tier.mul,buff);
if(!boostReq||!(boostReq.min<=999)||buff&&!tier.eggs&&req&&!req.fixedFinisher&&!(boostReq.min<req.min))return null;
return finisherLastOrder(combo,boostReq.finIdx);
}
function solverWalkFinisherTargets(search,fin,chips,freeCI,tiers,visit){
const full=solverFast&&solverCaps.finisher&&solverCaps.finisher();
const nG=search.killTargets.length,screen=solverFast&&solverFinisherBounds(search,fin,chips,freeCI);
for(const tier of tiers){
const fits=screen&&screen(tier);
if(screen&&!fits)continue;
const idxs=freeCI.map(()=>0);
for(;;){
if(!fits||fits(idxs)){
if(full&&full())return null;
const result=visit(tier,idxs);
if(result!==undefined)return result;
}
let j=0;
while(j<idxs.length&&++idxs[j]>=nG){idxs[j]=0;j++;}
if(j>=idxs.length)break;
}
}
return null;
}
function planAFinisher(combo,search,maxSlots){
const{killTargets}=search;
if(!killTargets||killTargets.length<2||!combo.every(v=>v.at>0))return null;
const aIdx=solverIndicesOf(combo,v=>{const sk=lookupSkill(v.id);return!!sk&&sk.target==='A';});
if(aIdx.length!==1)return null;
const fin=combo[aIdx[0]];
if(SolverActionGate.hits(fin)>1)return null;
const chips=combo.filter((_,i)=>i!==aIdx[0]),freeCI=[];
for(let ci=0;ci<chips.length;ci++){
const c=chips[ci],sk=lookupSkill(c.id);
if(sk&&sk.target==='S'&&!sk.aimGroup&&c.tgtGroup===undefined)freeCI.push(ci);
else if(!sk||sk.target!=='G'||c.tgtGroup===undefined)return null;
}
const multiPlayer=solverMultiPlayerEnabled();
const tiers=!multiPlayer&&isMultiTargetOnly(combo)?[]:[{eggs:0,mul:1}].concat(solverEggCanBenefit(fin,killTargets)?makeEggOnPrefix(null,combo,-1,maxSlots,multiPlayer):[]);
return solverWalkFinisherTargets(search,fin,chips,freeCI,tiers,(tier,idxs)=>{
for(const planned of makeEggOnPrefix(tier.eggs,[...chips.map((c,ci)=>{const k=freeCI.indexOf(ci);return k>=0?{...c,tgtGroup:idxs[k]}:c;}),fin])){
const pb=findBestAssignment(planned,search);
if(pb.rating==='gold')return{combo:planned,best:pb};
}
});
}
function solverResumeAssignment(combo,base,ordered,mercy){
return()=>{
const best=base.resume&&base.resume();
return best?{combo,best}:ordered&&ordered()||mercy&&mercy();
};
}
function applySolverOrder(entry,order){
if(!order)return;
const{combo,best,resume}=order;
if(best){
entry.combo=combo;entry.kill=best.rating;entry.eggAssign=best.eggAssign||null;
entry.assign=best.assign;entry.battleProof=best.battleProof;
return entry;
}else if(resume){
const previous=entry.resume;
entry.resume=()=>{
if(previous)previous();
if(!entry.battleProof)applySolverOrder(entry,resume());
delete entry.resume;
};
}
}
function improveSolverEntry(entry,context){
if(entry.kill==='gold')return;
const{T,assignmentSearch,killTargets}=context;
let damageMoves=0;
for(const v of entry.combo)if(v.at>0&&++damageMoves>1)break;
if(!damageMoves||damageMoves===1&&(!killTargets||killTargets.length<2))return;
if(T>1&&!(solverFieldMetal&&solverMetalCompanionCount())){
const pending=entry.pendingOrders,n=pending?pending.length:0;
for(let i=0;i<=n;i++){
const combo=(i<n?pending[i]:entry).combo;
const slots=combo.length<=SOLVER_ROUND_SIZE?SOLVER_ROUND_SIZE:SOLVER_MAX_ACTIONS;
const plan=solverFast&&pending?solverFinisherMemo(combo,assignmentSearch,slots):planAFinisher(combo,assignmentSearch,slots);
if(plan)return applySolverOrder(entry,plan);
}
}
if(getRankOrderValue(entry.kill))return;
applySolverOrder(entry,solverRecoverMercy(context,entry.combo));
}
function improveSolverEntries(context){
const{canFilter,hexId,killTargets,T,filtered,stop}=context;
if(!canFilter||!hexId||!killTargets&&T!==1)return false;
while(context.improveIndex<filtered.length){
const entry=filtered[context.improveIndex++];
improveSolverEntry(entry,context);
if(stop&&stop.on&&entry.kill==='gold'&&solverVerdictGold(stop,entry.battleProof)){stop.gold=true;return true;}
}
return false;
}
const SOLVER_SHOW_MAX=30;
function solverPlanIdentityKey(combo,band){
const ids=[];
let fixedForm=false;
const plan=combo.filter(v=>v.at>0).map(v=>{
const sk=lookupSkill(v.id),fixed=weaponMetaValue(v.equip||sk.equip,'fixedDmg');
const baseSkillId=fixed&&sk.baseSkillId!==undefined?sk.baseSkillId:sk.id,baseSkill=fixed&&lookupSkill(baseSkillId);
if(!band)ids.push(baseSkillId);
if(fixed)fixedForm=true;
const representative=solverBasicSkillOf(baseSkill?{...v,id:baseSkillId,jp:baseSkill.jp,needle:false}:v)||baseSkillId;
if(band)return representative+'|'+v.at;
return[representative,v.at,SolverActionGate.hits(v),v.earlyKill?1:0,fixed?0:v.needle?1:0].join('|');
}).sort().join('+');
return[plan,ids.sort().join('+'),fixedForm];
}
function mergeSolverPlanVariants(byKey,hexId){
const rating=e=>e.kill||e.conditionProof&&e.conditionProof.rating;
return Array.from(byKey.values(),group=>{
let head=group[0],tier;
const rank=rating(head);
for(let i=1;i<group.length;i++){
const e=group[i];
if(e===head||rating(e)!==rank)continue;
const bare=e.fixedForm!==head.fixedForm?+e.fixedForm-+head.fixedForm:rank==='gold'&&e.buffCount!==undefined&&head.buffCount!==undefined?+(e.buffCount>0)-+(head.buffCount>0):0;
if(bare<0){head=e;tier=null;}
else if(!bare){
if(tier==null)tier=solverPlanHeadTier(head,hexId);
if(!tier)continue;
const t=solverPlanHeadTier(e,hexId);
if(t<tier){head=e;tier=t;}
}
}
if(group.length>1)head.planVariants=group.filter(e=>e!==head);
return head;
});
}
function solverFinisherLevels(rows,hexId,chars,multi){
if(rows.length<2)return rows.length?[rows]:[];
const levels=new Map();
for(const e of rows){
const ci=e.finish=solverFinalActionIndex(e.combo,true,true);
const score=ci===undefined?5242879:solverOrder.rank(e.combo[ci],hexId,chars,e.floorDead,multi);
solverMapEntry(levels,score,()=>[]).push(e);
}
return[...levels.keys()].sort((a,b)=>b-a).map(k=>levels.get(k));
}
function solverChipRank(e,hexId,chars,multi){
const rank=()=>{
const ci=solverChipActionIndex(e.combo,(e.battleProof||e.conditionProof).actionResults,e.finish);
return ci>=0?solverOrder.rank(e.combo[ci],hexId,chars,e.floorDead,multi,true):-1;
};
return solverFast?solverSavedChipRank(e,rank):rank();
}
function solverResultLayers(entries,planType,metalFallback){
const seen=new Set(),layers=new Map();
for(const entry of entries){
const{combo,battleProof}=entry;
entry.actionSig=solverComboActionSignature(combo);
const sig=JSON.stringify(battleProof?[combo.some(v=>v.tgtGroup!==undefined||v.priSwap)
?solverComboActionSignature(combo.map(v=>v.tgtGroup===undefined&&!v.priSwap?v:{...v,tgtGroup:undefined,priSwap:undefined})):entry.actionSig,battleProof]
:[entry.actionSig,entry.eggAssign||{},entry.fallbackKind||'']);
if(seen.has(sig))continue;
seen.add(sig);
solverMapEntry(layers,solverOrder.layer(entry,planType,metalFallback),()=>[]).push(entry);
}
return[...layers.keys()].sort((a,b)=>b-a).map(k=>layers.get(k));
}
function solverMainKillRivals(combo,bat,total,onlyMain,visit){
let first=0;
if(onlyMain){
const mercy=solverMercyIndex(combo),last=solverFinalActionIndex(combo,true,true);
if(mercy>=0&&last>mercy)first=last;
}
if(!first&&solverRoundCost(combo,total,true)&&combo.reduce((sum,v)=>sum+v.at,0)===bat)first=SOLVER_ROUND_SIZE;
for(let ci=first;ci<combo.length;ci++){
const action=combo[ci];
if(!solverPlainForm(action)||weaponMetaValue(action.equip,'fixedDmg'))continue;
const basic=SOLVER_BASIC_SKILLS.includes(action.id),base=basic?action.id:solverBasicSkillOf(action),sk=base&&lookupSkill(action.id);
if(!sk||!isHitBased(sk)||action.tgtGroup>0&&SolverActionGate.locksGroup(sk))continue;
if(visit)visit(ci,basic,base,sk);
else if(!basic)return true;
}
return false;
}
function solverRivalIndex(rows,useStats,bat,total,onlyMain){
const slots=new Map();
for(const e of rows){
const proof=useStats?e.battleProof:e.conditionProof;
let parts,context;
solverMainKillRivals(e.combo,bat,total,onlyMain,(ci,basic,base,sk)=>{
if(!parts){
parts=e.actionSig.split('\x1e');
context=JSON.stringify([proof.rating,proof.assign,proof.eggAssign,proof.fallbackKind])+'\x1d';
}
const own=parts[ci];
parts[ci]=base;
const key=context+parts.join('\x1e');
parts[ci]=own;
solverMapEntry(slots,key,()=>[]).push({e,ci,basic,sk});
});
}
for(const list of slots.values()){
if(list.length<2||!list.some(x=>x.sk.id!==list[0].sk.id))continue;
for(const{e,basic}of list)if(!basic)(e.rivals||(e.rivals=[])).push(list);
}
}
function solverRivalQueue(rows,pending,selected,full){
solverKeep(rows,e=>!e.replaced&&(!full||selected.has(e.planKey)));
const rivals=[];
for(const e of rows)if(e.rivals){
for(const list of e.rivals)if(!list.queued){
list.queued=true;
rivals.push(list);
for(const{e:peer}of list)if(!peer.lazyBounds&&peer.conditionState&&!peer.ordered){
peer.ordered=true;
pending.push(peer);
}
}
e.rivals=null;
}
return rivals;
}
function solverOrderingBounds(rows,selected,pending,useStats,multi,targets){
const keys=new Set(selected);
for(const e of rows)keys.add(e.planKey);
if(keys.size>SOLVER_SHOW_MAX){
rows.ranked=true;
if(!useStats&&multi)for(const e of rows)if(e.finish>0&&e.conditionState&&!e.ordered){
const c=e.combo,ci=solverChipActionIndex(c,null,e.finish);
if(ci<0)continue;
if(solverFast&&solverMetalChipFixed(e,c,ci,targets))continue;
e.ordered=true;
pending.push(e);
}
return pending.length>0;
}
return false;
}
function solverBattleSummary(monGroups,monId,mercyLv,forceKillAll,metal=true){
const groups=monGroups||[],T=groupTotal(groups),mainGroup=monGroups&&monGroups[0],sups=groups.filter(g=>!g.isMain),nonMetalSups=sups.filter(g=>g.count>0&&g.hex&&!(metal&&isMetalHex(g.hex)));
mercyLv=mercyLv>0?mercyLv:99;
const effectiveDeath=(g,lv=mercyLv)=>g&&solverMercyCanRemove({hex:g.hex,death:g.death,alive:true},lv)?g.death:0;
const metalFallback=metal&&isMetalHex(monId)&&nonMetalSups.some(g=>effectiveDeath(g)===0);
let planType='kill_all',postAlive=T;
if(T>1&&mainGroup){
let stay=0,leave=0,mixed=false;
for(const g of sups){const d=effectiveDeath(g);if(d===0){stay+=g.count;mixed=mixed||g.count>0&&metal&&isMetalHex(g.hex)!==isMetalHex(monId);}else if(d>0)leave+=g.count;}
const main=effectiveDeath(mainGroup);
if(main===0&&leave>0&&mixed){planType='kill_mercy_clear';postAlive=mainGroup.count-1+stay;}
else if(main===0&&leave>0){planType='mercy_first';postAlive=mainGroup.count+stay;}
else if(main>0&&(mainGroup.count>=2||leave>0)){planType='kill_mercy_clear';postAlive=stay;}
}
const naturalPlanType=planType;
if(forceKillAll){planType='kill_all';postAlive=0;}
const effMon=planType==='kill_all'?T:planType==='kill_mercy_clear'?1+postAlive:postAlive;
return{T,nonMetalSups,metalFallback,planType,naturalPlanType,postAlive,effMon,effectiveDeath,mercyLv};
}
function deriveSolverBattlePlan(monGroups,monId,mercyLv,forceKillAll,mercyLevels,metal=true){
const summary=solverBattleSummary(monGroups,monId,mercyLv,forceKillAll,metal);
const{T,nonMetalSups,metalFallback,planType,naturalPlanType,postAlive,effMon,effectiveDeath}=summary;
mercyLv=summary.mercyLv;
let maxPostAlive=postAlive,mercyCertain=null;
if(planType!=='kill_all'){
const afterMain=planType==='kill_mercy_clear'?1:0,left=(g,i)=>(g.count||1)-(i===0?afterMain:0);
let minLv=mercyLv;
for(const lv of mercyLevels||[])if(lv<minLv&&monGroups.some((g,i)=>left(g,i)>0&&effectiveDeath(g,lv)>0))minLv=lv;
mercyCertain=monGroups.map(g=>effectiveDeath(g,minLv)>0);
maxPostAlive=monGroups.reduce((sum,g,i)=>sum+(mercyCertain[i]?0:left(g,i)),0);
}
return{T,onlyMain:planType==='mercy_first'&&maxPostAlive===1,round2Cost:solverRound2RemovalCost(T),hexId:monId,isMetal:metal&&isMetalHex(monId),nonMetalSups,metalFallback,planType,naturalPlanType,postAlive,effMon,maxPostAlive,mercyCertain,effectiveDeath,targets:()=>(monGroups||[]).map(g=>({hex:g.hex,count:g.count,death:effectiveDeath(g)}))};
}
function solverKmcReach(spec,forms,sSkills){
const{spaces,maxPostAlive,postAlive,order,bat}=spec;
const headSlots=Math.max(1,...spaces.map(sp=>sp.hiLen-1)),tail=maxPostAlive>0;
const search=tail?buildSolverATSearch({variants:forms,late:forms.length},bat,headSlots-1):buildSolverATSearch(order,bat,headSlots);
const random=postAlive>1?forms.filter(v=>isSolverRandomTargetSkill(lookupSkill(v.id))).map(v=>v.at):[];
for(const sp of spaces){
if(!tail&&sp.key==='r1'&&!search.reachesDepth(0,sp.target,3,headSlots))sp.short=true;
sp.roots=sSkills.map((v,i)=>search.reachesDepth(tail?0:i,sp.target-v.at,Math.max(0,sp.loLen-3),sp.hiLen-2));
sp.random=sp.hiLen>=4&&random.length>0&&sSkills.some((v,i)=>sp.roots[i]&&random.some(at=>search.reachesDepth(0,sp.target-v.at-at,Math.max(1,sp.loLen-4),sp.hiLen-3)));
}
if(tail){
const state=solverStructureStep(spec.walk);
solverStructureStep(state,ACT_MERCY);
spec.tailShape={maxMonCount:maxPostAlive,hex:spec.hexId,groupCounts:state.groupMax,fieldTotal:state.otherMax+state.metalAlive};
}
if(solverFast)spec.table=search.table;
else spec.head=search;
}
function solverRoundOptions({bat,round2Cost,canRound2,hexId,maxPostAlive,walk},stage,open){
const{T,postAlive,planType}=walk,kmc=planType==='kill_mercy_clear';
const forms=solverFast&&_solverGoldState&&_solverGoldState.openingForms||expandSolverCombos(T);
if(solverFast&&_solverGoldState)_solverGoldState.openingForms=null;
if((_solverUseStats||kmc&&!maxPostAlive&&stage==='r1')&&!walk.killTargets.some(t=>solverNeedleTargetOK(t.hex)))solverKeep(forms,v=>!v.needDeath0);
const gated=kmc&&!walk.isMetal&&solverFieldMetal&&solverMetalCompanionCount()>0;
const eligible=kmc?forms.filter(v=>{
if(gated&&isMetalExecutionAction(v))return false;
const sk=lookupSkill(v.id);
return!!sk&&sk.target==='S'&&v.at>0&&v.at<=bat;
}):forms;
const order=solverATOrder(eligible,bat,!kmc&&T>1,hexId,open);
if(kmc){
const sSkills=order.variants,fource=!walk.isMetal&&hexId?pickBestFource(hexId):null;
const spaces=solverRoundSpaces(bat,round2Cost,canRound2,stage,(key,target,round,loLen,hiLen)=>({key,target,loLen,hiLen,random:postAlive>1}));
const spec={bat,T,postAlive,maxPostAlive,round2Cost,canRound2:!!canRound2,hexId,kmc,order,walk,kmcFourceAction:fource?makeSolverAction(fource):null,...solverApplyBuildContext(),spaces};
solverKmcReach(spec,forms,sSkills);
return spec;
}
return solverKillAllReach(order,bat,round2Cost,canRound2,stage,walk);
}
function buildKmcRootSpace(spec,space,rootIdx,headSearch){
const combos=[],finishers=[],sSkills=spec.order.variants,root=sSkills[rootIdx];
const targets=spec.fieldHexes||(spec.hexId?[spec.hexId]:null),fource=spec.kmcFourceAction,multi=solverMultiPlayerEnabled(),
metals=!spec.walk.isMetal&&solverFieldMetal?solverMetalCompanionCount():0;
const full=out=>solverFast&&out.length>space.cap,done=()=>full(combos)&&(!space.random||full(finishers));
const ok=c=>c.length>=space.loLen&&c.length<=space.hiLen&&(multi||!isMultiTargetOnly(c))&&solverCandidateStructureOK(c,spec.walk);
const extra=[],pairs=[];
const push=(out,c)=>{const dup=c.length>SOLVER_ROUND_SIZE&&solverOnceMap(c),to=dup&&c.some(v=>solverOnceClash(dup,v,c)>1)?pairs:out;if(!full(to)&&ok(c))to.push(c);};
const check=action=>solverEggCanBenefit(action,targets)?fource&&solverEggCanBenefit(action,targets,null,1)?2:1:0;
const benefitOf=solverFast?solverKmcBenefits(check):check;
const bestBenefit=list=>{
let best=0;
for(const action of list){
const benefit=benefitOf(action);
if(benefit===2||benefit===1&&!fource)return benefit;
if(benefit>best)best=benefit;
}
return best;
};
const tailShape=spec.tailShape&&(solverFast?solverKmcTail(spec):spec.tailShape);
const append=(out,head,remaining,free,lateOnly,buffs)=>{
if(full(out)||metals&&remaining===0)return buffs;
const headMercy=[...head,ACT_MERCY],each=b=>{
const bare=b?headMercy.concat(b):headMercy;
push(out,bare);
if(bare.length<space.hiLen){
if(!solverFast||buffs===undefined)buffs=bestBenefit(head);
const tail=b?bestBenefit(b):0,benefit=Math.max(buffs,tail);
const placed=benefit>0?makeEggOnPrefix(1,bare,tail>0?headMercy.length-1:-1):[];
if(benefit>0)push(out,placed[0]);
if(tail>0)push(out,placed[1]);
if(benefit===2)push(out,[fource,...bare]);
if(tail===2)push(out,[...headMercy,fource,...b]);
for(let k=tail>0?2:1;k<placed.length;k++)if(ok(placed[k]))extra.push(placed[k]);
}
return full(out);
};
if(remaining===0)each(null);
else try{solveBattleCombo(remaining,spec.postAlive,free,null,{...tailShape,plain:!lateOnly,lateOnly,keep:c=>{if((!metals||solverMetalSupOK(c,metals))&&each(c))throw each;return null;}});}
catch(stop){if(stop!==each)throw stop;}
return buffs;
};
const{removal,chips}=headSearch.pruning||{},capacity=spec.T-1;
const visit=(start,head,sum,spent,used,peak)=>{
if(spent>capacity||chips&&used-peak*(capacity-spent)>=chips.limit||done())return;
const remaining=space.target-sum,free=space.hiLen-head.length-1;
if(!headSearch.reachesDepth(spec.maxPostAlive>0?0:start,remaining,Math.max(0,space.loLen-head.length-2),free))return;
const headOnly=spec.postAlive===0&&remaining===0;
if(headOnly||spec.maxPostAlive>0&&remaining>0&&free>=1){
const buffs=append(combos,head,remaining,free,false);
if(!headOnly&&space.random&&free>=2)append(finishers,head,remaining,free,true,buffs);
}
if(free<1)return;
for(let k=spec.order.sequence?0:start;k<sSkills.length;k++){
const i=spec.order.sequence?spec.order.sequence[k]:k;
if(i<start||sum+sSkills[i].at>space.target||solverOnceClash(headSearch.once,sSkills[i],head)>(space.hiLen>SOLVER_ROUND_SIZE?1:0))continue;
const cost=chips?chips.values[i]:0;
head.push(sSkills[i]);
visit(i,head,sum+sSkills[i].at,spent+(removal?removal.values[i]:0),used+cost,Math.max(peak,cost));
head.pop();
if(done())return;
}
};
const cost=chips?chips.values[rootIdx]:0;
visit(rootIdx,[root],root.at,removal?removal.values[rootIdx]:0,cost,cost);
return{combos,finishers,extra,pairs};
}
function solverMetalDistinctOrders(combos,isMetal){
if(isMetal||!solverMetalCompanionCount())return combos;
const seen=new Set(),orders=[];
for(const c of combos){
const nc=solverMetalExecutionsLast(c),key=solverComboActionSignature(nc,true);
if(!seen.has(key)){seen.add(key);orders.push(nc);}
}
return orders;
}
function solverPlanPayload(options,killAll,stage){
if(solverFast)return solverShardPlan(options,killAll,stage);
if(killAll)return;
const spec=solverRoundOptions(options,stage,!solverBlockRuleEnabled());
const{variants,sequence}=spec.order,head=spec.head,result={};
head.once=solverOnceMap(variants);
for(const space of spec.spaces){
const rows=result[space.key]=[],late=[],extra=[],pairs=[];
for(let k=0;k<variants.length;k++){
const i=sequence?sequence[k]:k;
if(!space.roots[i])continue;
const part=buildKmcRootSpace(spec,space,i,head);
for(const c of part.combos)rows.push(c);
for(const c of part.finishers)late.push(c);
for(const c of part.extra)extra.push(c);
for(const c of part.pairs)pairs.push(c);
}
for(const group of[late,extra,pairs])for(const c of group)rows.push(c);
}
return result;
}
function buildSolverPlanCombos(options){
const{bat,round2Cost,hexId,maxPostAlive,excludedPads,excludedPadsAfterMercy,supPads,phaseBCounts,walk,_metalHPs,_metalCount,_round2}=options;
const{T,isMetal,planType,postAlive}=walk,depth=options.depth,stage=_round2?'r2':'r1';
const killAll=planType==='kill_all',mercy=planType==='mercy_first'||isMetal&&!killAll;
const lead=mercy?planType!=='mercy_first':isMetal&&T>_metalCount;
const prepared=mercy?null:solverPlanPayload(options,killAll,stage);
if(prepared===false)return null;
const rounds=solverRoundSpaces(bat,round2Cost,_round2,stage,(key,target,round,least,slots)=>{
if(!mercy&&(!killAll||prepared&&Object.prototype.hasOwnProperty.call(prepared,key)))return prepared[key]||[];
if(mercy&&depth&&least>depth||lead&&round===2&&target===bat&&round2Cost)return[];
const limits=mercy&&solverFast&&solverMercyLimits(options,round,target,slots);
if(depth)slots=least=depth;
const place=c=>{
const trial=solverMercyPlacements(c,walk,round)[0];
return trial&&limits&&limits.screen&&solverPartyCannotClear(trial,limits.screen,1,null,true)?null:trial;
};
if(!isMetal)return mercy?solveBattleCombo(target,postAlive,slots,null,{maxMonCount:maxPostAlive,hex:hexId,least,walk,keep:place,round,party:limits&&limits.search,atLimits:limits&&limits[round]}):solveBattleCombo(target,T,slots,hexId,{walk,least,priority:options.priority});
const orders=solveMetalComboOrders(target,mercy?maxPostAlive+lead:T,slots,_metalCount,_metalHPs,excludedPads,hexId,supPads,mercy&&round===1?excludedPadsAfterMercy:undefined,phaseBCounts,mercy?postAlive+lead:T,least,lead);
if(!mercy)return orders;
return orders.filter(c=>lead?c.some(v=>v.metalFirst):round!==2||!solverFast||!solverMercyBlocks(c,walk,c.length,c.length-SOLVER_ROUND_SIZE-_metalCount)).map(place).filter(Boolean);
},mercy);
let combos=rounds.length===1?rounds[0]:rounds[0].concat(rounds[1]);
if(solverFieldMetal&&combos.length)combos=solverMetalDistinctOrders(combos,isMetal);
return combos.map(sortComboByPriority);
}
function evaluateSolverCandidate(combo,context,boostOnly){
const{hexId,isMetal,canFilter,genericSwapRanks,assignmentSearch,genericSwapOf,filtered,T,walk,combos,killTargets,singleNonMetal,useStats,_offRanks,stop}=context;
const genericSwap=canFilter?solverGenericSwapKey(context,combo):null,genericSwapBest=genericSwap?solverGenericSwapRank(genericSwap,genericSwapRanks):-1;
if(genericSwapBest===2){solverGenericSwapRank(genericSwap,genericSwapRanks,2,genericSwapBest);return;}
let req,baseRank=0;
const add=(entry,resume,pending)=>{
if(pending&&canFilter)entry.pendingOrders=pending;
if(resume)applySolverOrder(entry,{resume});
filtered.push(entry);
};
if(!boostOnly){
if(canFilter){
raceMulKills={c:combo,k:new Set()};
const ordered=findBestOrderedAssignment(combo,assignmentSearch);
const orderedCombo=ordered.combo,kills=raceMulKills.k;raceMulKills=null;
const kill=ordered.best.rating;
baseRank=getRankOrderValue(kill);
if(!solverFast&&orderedCombo&&orderedCombo!==combo)orderedCombo.swapOrigin=combo.swapOrigin||combo;
solverGenericSwapRank(genericSwap,genericSwapRanks,baseRank,genericSwapBest,genericSwapOf,orderedCombo);
if(baseRank<2)solverRaceMulAdd(combo,context,kills);
const addOrder=order=>add(applySolverOrder({},order),order.resume,order.pending);
if(kill||ordered.resume||!ordered.impossible&&solverMercyPlacements(orderedCombo,walk,undefined,true).length)addOrder(ordered);
if(killTargets||baseRank<2){
const emitted=(combos.emitted||(combos.emitted=new Set()));
solverPriSwapCombos(combo,hexId,combos,!!killTargets,assignmentSearch,baseRank,addOrder,emitted);
}
}else if(singleNonMetal){
req=calcSolverMinStat(combo,hexId);
solverRaceMulAdd(combo,context);
filtered.push({combo:finisherLastOrder(combo,req?req.finIdx:solverRaceMulIndex(combo)),kill:null});
}else{
let _mCombo=combo,_mBest=useStats&&isMetal?findBestAssignment(combo,assignmentSearch):null,_mercyRecovered=false,resumeEntry;
if(_mBest&&_mBest.rating!=='gold'&&killTargets&&killTargets.length&&T>1){
let _alt=findBestOrderedAssignment(combo,assignmentSearch,1,null,()=>getRankOrderValue(_mBest.rating));
const base=_mBest,ordered=_alt&&_alt.resume;
let mercy;
if((!_alt||ordered)&&!base.rating){
const recovered=solverRecoverMercy(context,combo);
if(recovered&&recovered.best){_alt=recovered;_mercyRecovered=true;}
else mercy=recovered&&recovered.resume;
}
if(_alt&&_alt.best&&_alt.best.rating){_mCombo=_alt.combo;_mBest=_alt.best;}
else if(base.resume||ordered||mercy)resumeEntry=solverResumeAssignment(combo,base,ordered,mercy);
else if(!base.rating)_mCombo=null;
}else if(_mBest&&_mBest.resume)resumeEntry=solverResumeAssignment(combo,_mBest);
if(_mCombo){
const _kill=_mBest&&_mBest.rating||(isMetal?'metal':null);
const _mAssign=_mBest&&_mBest.assign||undefined;
const _entry={combo:_mCombo,kill:_kill,
assign:_mAssign,battleProof:_mBest&&_mBest.battleProof,...(_mercyRecovered?{eggAssign:_mBest.eggAssign,mercyRecovered:true}:{})};
add(_entry,resumeEntry);
let offFound;
if(!useStats){
const genericSwap=solverGenericSwapKey(context,_mCombo),cp=solverGenericSwapRank(genericSwap,_offRanks);
baseRank=2;
if(cp<2){offFound=solverOffProve(context,_entry);if(context.band)context.secure(_entry,offFound);const p=offFound.proof;baseRank=Math.max(cp,p?getRankOrderValue(p.rating):0);if(solverVerdictGold(stop,p))stop.gold=true;}
solverGenericSwapRank(genericSwap,_offRanks,baseRank,cp);
}else baseRank=getRankOrderValue(_kill);
if(baseRank<2)solverRaceMulAdd(combo,context,useStats?new Set():offFound.kills);
if(context.band){_entry.boost=baseRank<2;return;}
}
}
}
if(baseRank<2)solverBoostCombos(combo,context,req,baseRank,add);
}
function solverCandidateQueues(context){
const{useStats,multiPlayer,hexId,assignmentSearch}=context;
let raw=context.clusters?null:multiPlayer?context.combos:context.combos.filter(c=>!isMultiTargetOnly(c));
if(raw&&useStats&&context.planType==='kill_mercy_clear')solverKeep(raw,c=>c[c.length-1].id!==SKILL_ID.みのがす||solverEarlyStopStructureOK(c));
let grouped=false;
if(solverFast)({raw,grouped}=solverCandidateGroups(context,raw));
const combos=context.combos=grouped?raw:expandComboEquipVariants(raw,hexId),facts=assignmentSearch.forms;
const noNeedle=context.mon&&!context._offTargets.some(t=>solverNeedleTargetOK(t.hex));
if(noNeedle||context.isMetal)solverKeep(combos,c=>!c.some(v=>noNeedle&&v.needDeath0||context.isMetal&&v.needle));
if(!grouped){
if(facts)for(const c of combos)solverComboFacts(c,facts);
combos.sort(solverOrder.slots(facts||{get:solverComboFacts}));
}
if(solverFast&&context.band)solverQueueBands(context,combos,grouped);
else{
context.queues=useStats?[combos]:[[],[]];
if(!useStats)for(const combo of combos)context.queues[+combo.some(v=>v.at===0&&!isSolverNonDamageRemoval(v))].push(combo);
}
context.qi=0;context.ci=0;
}
function solverReleaseCandidates(context,p){
if(p||context.dispatched){
if(solverFast)_solverDmgCache.search.blockFields.delete(context._offTargets);
if(context.dispatched){context.seenOrders=null;return;}
if(context._offProofs)context._offProofs.clear();
p.rounds.length=0;
p.context=null;
return;
}
const{raceMulQueue}=context;
context.queues=context.combos=raceMulQueue.queue=null;
if(solverFast)solverReleaseEstimates(raceMulQueue);
}
function solverPruneGenericSwaps(filtered,context){
const ranks=new Map(context.genericSwapRanks),drop=new Set();
for(const e of filtered)e.genericSwap=solverGenericSwapKey(context,e.combo);
for(const e of filtered.slice().sort(solverOrder.swap)){
const rank=getRankOrderValue(e.kill),cp=solverGenericSwapRank(e.genericSwap,ranks,rank);
if(rank<=cp)drop.add(e);
}
solverKeep(filtered,e=>!drop.has(e));
}
function evaluateSolverCandidates(context){
const{useStats,multiPlayer,filtered,raceMulQueue,stop}=context;
if(context.done)return false;
if(!context.queues)solverCandidateQueues(context);
for(const queues=context.queues;context.qi<queues.length;context.qi++,context.ci=0){
let queue=queues[context.qi];
if(solverFast&&context.band&&queue.lb!==undefined){queue=solverCandidateBand(context,queue);if(!queue)break;}
raceMulQueue.queue=queue;
while(context.ci<queue.length){
if(solverFast&&solverPaused())return true;
if(solverFast&&context.remote&&solverPrefetchCandidates(context,queue,stop))return true;
const before=filtered.length,c=queue[context.ci++],end=context.band&&queue.length;
evaluateSolverCandidate(c,context);
if(solverFast&&context.band)solverBandPosition(context,c,queue,end,before);
if(stop&&stop.on&&useStats)for(let i=before;i<filtered.length&&!stop.gold;i++){
const e=filtered[i];
if(e.kill!=='gold'||!multiPlayer&&isMultiTargetOnly(e.combo))continue;
if(solverVerdictGold(stop,e.battleProof))stop.gold=true;
}
if(stop&&stop.on&&stop.gold)return true;
}
if(solverFast&&useStats&&context.band){
if(improveSolverEntries(context))return true;
solverReleaseBand(context);
}
context.ahead=0;
}
context.done=true;
if(solverFast&&context.band)solverMergeBands(context);
let kept=context.kept||0;
for(let i=kept;i<filtered.length;i++){
const entry=filtered[i];
if(!multiPlayer&&isMultiTargetOnly(entry.combo))continue;
if(!useStats){
let count=0;
for(const action of entry.combo)if(action.at===0&&!isSolverNonDamageRemoval(action))count++;
entry.buffCount=count;
}
filtered[kept++]=entry;
}
filtered.length=context.kept=kept;
solverReleaseCandidates(context);
return false;
}
function proveSolverEntries(args,context){
const{useStats}=context,{filtered}=args;
if(!useStats){
solverProofOrder(args,context);
const{selected}=args;
let orange=args.orange;
for(;;){
const paused=solverProofBatch(args,context,orange);
if(paused!==undefined)return paused;
if(orange)break;
if(!args.below&&_solverGoldState.below){
solverLowPriorityQueue(args,context);
continue;
}
if(args.hold)return false;
if(!solverOrangeOpen())break;
orange=args.orange=true;args.next=0;
}
solverKeep(filtered,e=>{
const found=selected.get(e);
if(!found)return false;
const proof=found.proof;
if(solverFast&&context.detail)solverCarryDetail(context,e,found);
e.combo=found.combo;
e.conditionProof=proof;
e.conditionState=found.state;
e.fallbackKind=proof.fallbackKind;
e.assign=proof.assign;e.eggAssign=proof.eggAssign;
e.kill=null;
return true;
});
}else{
if(args.hold)return false;
if(solverOrangeOpen())for(const entry of filtered)if(entry.resume)entry.resume();
solverKeep(filtered,e=>{
const p=e.battleProof;
if(!p)return false;
e.kill=p.rating;e.eggAssign=p.eggAssign;
e.fallbackKind=p.fallbackKind;
delete e.resume;
delete e.pendingOrders;
solverNoteGold(p.rating);
return true;
});
solverPruneGenericSwaps(filtered,context);
}
return false;
}
function solverPlanBuild(prepared,meta){
const{isMetal,T,hexId,round2Cost}=meta;
const{monGroups,killTargets,chars,useStats,blockRule,bat,canRound2,deferKillAll,_metalHPs,_metalCount}=prepared;
const{planType,postAlive,maxPostAlive,mercyCertain,effMon,nonMetalSups:_nonMetalSups,effectiveDeath:_effDeath}=meta;
let excludedPads=null,excludedPadsAfterMercy=null,supPads=null;
if(isMetal&&_nonMetalSups.length>0)({excludedPads,excludedPadsAfterMercy,supPads}=solverMetalSupportPads(monGroups,_nonMetalSups,_effDeath,chars));
const phaseBCounts=isMetal&&killTargets?killTargets.map((t,i)=>isMetalHex(t.hex)||planType!=='kill_all'&&mercyCertain&&mercyCertain[i]?0:t.count||0):null;
const guardedAfter=!useStats&&blockRule&&!!mercyCertain&&killTargets.every((g,i)=>mercyCertain[i]||MONSTER_DB[g.hex].s[4]>0);
const walk={isMetal,killTargets,T,planType,postAlive,effMon,mercyCertain,guardedAfter,onlyMain:meta.onlyMain};
return{partial:prepared.partial,bat,canRound2,deferKillAll,round2Cost,hexId,maxPostAlive,excludedPads,excludedPadsAfterMercy,supPads,phaseBCounts,walk,_metalHPs,_metalCount};
}
function*solverLayerFull(e,proof,walk,secured){
const{useStats,isMetal,bat,T}=e;
if(useStats&&!solverFieldMetal&&e.filtered.length+secured.size>=SOLVER_SHOW_MAX){
proof.hold=false;
while(proveSolverEntries(proof,e))yield;
}
for(const row of useStats?e.filtered:proof.selected.values()){
const witness=useStats?row.battleProof:row.proof;
if(!witness||witness.rating!=='gold'||witness.fallbackKind||!isMetal&&solverMainKillRivals(row.combo,bat,T,walk.onlyMain))continue;
if(useStats&&proof.hold&&solverComboFacts(row.combo,e.assignmentSearch.forms).slots.length)continue;
secured.add(solverPlanIdentityKey(row.combo)[0]);
if(secured.size>=SOLVER_SHOW_MAX)return true;
}
return false;
}
function*solverRoundLayers(p,round,canPartial,prior){
const{canFilter,singleNonMetal,isMetal,useStats}=p.context;
const build=p.build,walk=build.walk,mercy=walk.planType!=='kill_all';
const split=round&&canFilter&&!solverFieldMetal&&!mercy&&!singleNonMetal;
const layered=round&&(isMetal||walk.planType==='mercy_first'||singleNonMetal&&!useStats||split);
const last=layered?SOLVER_MAX_ACTIONS-Number(mercy):0;
const mercyAT=solverFast&&layered&&!isMetal&&mercy?[]:null;
if(mercyAT&&useStats&&!solverFieldMetal)mercyAT.search=p.context.assignmentSearch;
let secured,groups;
if(prior)p.rounds=[];
for(let depth=prior?0:layered?SOLVER_ROUND_SIZE+1-Number(mercy):0;depth<=last;depth++){
if(prior&&!(p.deferred&(1<<depth))){
const row=prior.find(t=>t.depth===depth);
if(!row)continue;
p.rounds.push(row);
while(proveSolverEntries(row.proof,row.e))yield;
if(depth!==last&&solverGoldFound()&&(yield*solverLayerFull(row.e,row.proof,walk,secured||(secured=new Set()))))break;
continue;
}
let combos;
if(p.mode==='partial')combos=build.partial[round]||[];
else if(split){
if(!groups){
while(!(combos=buildSolverPlanCombos({...build,_round2:true})))yield;
groups=Array.from({length:last+1},()=>[]);
for(const c of combos)groups[c.length].push(c);
}
combos=groups[depth];
}else{
const layer=round?{...build,_round2:true,depth,mercyAT}:build;
if(!prior&&depth&&singleNonMetal&&!useStats)layer.priority=p;
while(!(combos=buildSolverPlanCombos(layer)))yield;
if(canPartial&&p.mode==='main')build.partial[round]=combos.filter(c=>c[c.length-1].id===SKILL_ID.みのがす);
}
if(!combos.length)continue;
window._solverSolvable=true;
const band=solverFast&&solverLayerBand(p.context,combos,walk,depth,secured);
const e={...p.context,combos,filtered:[],improveIndex:0,band},proof={filtered:e.filtered,hold:true};
p.rounds.push({e,proof,depth});
while(evaluateSolverCandidates(e)||improveSolverEntries(e)||proveSolverEntries(proof,e))yield;
if(solverFast&&layered&&useStats&&!solverFieldMetal)e.assignmentSearch.byTension.clear();
if(!solverFast&&!singleNonMetal||depth===last||!solverGoldFound())continue;
if(!secured)secured=new Set();
if(yield*solverLayerFull(e,proof,walk,secured))break;
}
}
function*solverBattleStages(plan,select,g,natural,monGroups,targets,killOnly,canRound2,useStats){
const{T,metalFallback}=natural;
const prior=[],canPartial=!killOnly&&!metalFallback&&natural.planType==='kill_mercy_clear'&&T-monGroups[0].count>=2&&targets.some((t,i)=>i>0&&t.death>0);
let winners;
for(const fallback of[false,true]){
const group=[];
if(!fallback){
if(!metalFallback&&!window._solverFallback&&!(killOnly&&natural.naturalPlanType!=='kill_all'))group.push(plan(killOnly?'kill':'main',false));
}else{
if(killOnly&&prior.length)break;
if(canPartial&&prior.some(p=>p.build.partial&&p.build.partial.some(rows=>rows&&rows.length)))group.push(plan('partial',true));
if(metalFallback&&!killOnly)group.push(plan('metal',true));
group.push(plan('kill',true));
}
g.below=false;
for(let round=0;round<=(canRound2?1:0);round++){
for(const p of group){
select(p);
yield*solverRoundLayers(p,round,canPartial);
}
if(solverGoldFound())break;
}
if(!useStats&&!solverGoldFound()){
g.below=true;
for(const p of group){
select(p);
if(p.deferred)yield*solverRoundLayers(p,1,false,p.rounds);
else for(const{e,proof}of p.rounds)while(proveSolverEntries(proof,e))yield;
}
}
if(solverGoldFound()){winners=group;break;}
prior.push(...group);
}
g.orange=!winners;
if(winners)prior.length=0;
const filtered=[];
for(const p of winners||prior){
if(g.orange&&p.mode==='partial')continue;
select(p);
for(const{e,proof}of p.rounds){
if(proof.hold){
proof.hold=false;
while(proveSolverEntries(proof,e))yield;
}
for(const row of e.filtered)if(!winners||(useStats?row.kill:row.conditionProof.rating)==='gold'){
if(p.fallback)row.fallback=true;
filtered.push(row);
}
}
solverReleaseCandidates(p.context,p);
if(g.orange&&filtered.length)break;
}
return filtered;
}
function pickSolverPlanVariants(list,useStats,own){
const seen=new Map(),plan=[],skills=[];
for(const v of list){
const key=useStats?v.skillKey+'|'+v.battleProof.pathSig+(v.fallback?'|fallback':'')+'|'+(v.fallbackKind||'')+(v.fixedForm?'|'+v.actionSig:''):v.conditionProof;
const row=seen.get(key);
if(row){row.sameCount++;continue;}
const fresh={entry:v,sameCount:1};
seen.set(key,fresh);
(v.skillKey===own?plan:skills).push(fresh);
}
return{plan,skills};
}
function solverRowUsage(row,proof){
if(!row.statFields)return proof.usage;
const byActor=new Map(),actions=row.statFields;
row.combo.forEach((v,ci)=>{
const index=proof.assign&&proof.assign[ci];
if(index===undefined)return;
const offset=ci*3,equip=actions[offset],keys=actions[offset+1],stats=Array.isArray(keys)?keys:keys?[keys]:[];
let entry=byActor.get(index);
if(!entry)byActor.set(index,entry={index,stats:[],actions:[]});
const action={ci,stats,equip};
if(actions[offset+2]!==undefined)action.atk=actions[offset+2];
entry.actions.push(action);
for(const key of stats)if(!entry.stats.includes(key))entry.stats.push(key);
});
const usage=[...byActor.values()].sort(solverOrder.index);
if(row.neutralConditions){proof.usage=usage;row.statFields=null;}
return usage;
}
function solverOutputRows(chars,useStats,isMetal,targets,bat,shownList){
const actors=Array.from(chars.keys());
const neutralTargets=useStats||!shownList.length?null:(targets||[]).map(g=>{
const mon=MONSTER_DB[g.hex],hp=mon?mon.s[0]:null;
return{hex:g.hex,name:getMonsterShieldName(g.hex),count:g.count||1,
hp,hpLow:hp===null?null:monHpMin(hp)};
});
const rowOf=({entry:v,sameCount})=>{
const row={
combo:v.combo,actionSig:v.actionSig,killTargets:targets,fieldMetal:solverFieldMetal,
eggAssign:v.eggAssign,assign:v.assign,
defend:useStats&&isMetal&&!v.mercyRecovered?undefined:actors.filter(i=>!v.assign.includes(i)),
...(v.fallback?{fallback:true}:{}),
...(v.fallbackKind?{fallbackKind:v.fallbackKind}:{}),
...(sameCount===undefined?{}:{sameCount,skillKey:v.skillKey}),
battleProof:useStats?v.battleProof:null,
neutralConditions:useStats?null:buildSolverNeutralConditions(v,neutralTargets,bat)};
const proof=useStats?row.battleProof:row.neutralConditions.proof;
row.statFields=solverConditionStatUsage(v.combo,proof,targets,null,useStats,solverFieldMetal);
return row;
};
return e=>{
const row=rowOf({entry:e});
if(e.planVariants){
const{plan,skills}=pickSolverPlanVariants(e.planVariants,useStats,e.skillKey);
row.planVariants=plan.map(rowOf);
row.skillVariants=skills.map(rowOf);
}
return row;
};
}
function solverDashResult(solvable,extra){return{html:SOLVER_DASH,comboMap:{},buckets:{},fallback:false,solvable,incomplete:false,needsKillAll:null,...extra};}
function solverKathwackRates(monId,monGroups,chars){
const groups=monGroups&&monGroups.length?monGroups:monId?[{hex:monId,count:1}]:[];
const might=Math.max(...chars.map(c=>c.stats.might||0)),full=799,baseAcc=Math.min(100,75+Math.max(0,might-200)*25/(full-200));
const shown=mergeSameSpeciesGroups(groups).merged,multi=shown.length>1||(shown[0]&&shown[0].count>1);
let wipe=1,anyRes=false;
for(const g of shown){
const res=MONSTER_DB[g.hex].s[12],eff=baseAcc*res/100;
wipe*=Math.pow(eff/100,g.count||1);
if(res<100)anyRes=true;
g.res=res;g.eff=eff;
}
return{might,full,baseAcc,shown,multi,wipe,anyRes};
}
function renderSolverResult(bat,monGroups,monId,mapDeft,canRound2,deferKillAll,fieldMetal,batChecked){
canRound2=solverAllowsRound2(mapDeft,canRound2);
_solverSearchIncomplete=false;_solverSearchLimited=false;window._solverRenderError=null;
const g=_solverGoldState={gold:false,orange:false};
try{
window._solverSolvable=null;
if(bat<0)return'';
const useStats=solverUseStatsEnabled(),multiPlayer=solverMultiPlayerEnabled(),chars=readCharStatsFromDom(),blockRule=solverBlockRuleEnabled();
_solverUseStats=useStats;
if(!batChecked&&solverBatUnreachable({bat,monGroups,canRound2,metal:fieldMetal},useStats?chars:null)){window._solverSolvable=false;return SOLVER_DASH;}
if(solverFast)resetSolverDamageCache(useStats,chars,(monGroups[0]||{}).hex);
if(bat===0){
const casters=solverKathwackCasters(monGroups,chars,useStats);
if(casters.length){window._solverSolvable=true;return renderKathwackPlan(monId,monGroups,casters);}
window._solverSolvable=false;
return SOLVER_DASH;
}
const mercyLv=maxCharLv(chars),levels=chars.map(c=>c.lv||99),
natural=deriveSolverBattlePlan(monGroups,monId,mercyLv,false,levels,fieldMetal),
{T,round2Cost,hexId,isMetal,metalFallback}=natural,mon=MONSTER_DB[hexId]||null,
targets=natural.targets(),killTargets=T>1?targets:null;
solverApplyBuildContext({groupCounts:killTargets&&killTargets.map(t=>t.count),fieldTotal:killTargets?T:null,useStats,fieldHexes:monGroups.map(g=>g.hex),fieldMetal});
const _metalHPs=[];
if(solverFieldMetal)for(const g of monGroups)if(isMetalHex(g.hex)){
const s=(MONSTER_DB[g.hex]||{}).s;
const h=(s&&s[0])?s[0]:999;
for(let i=0;i<(g.count||1);i++)_metalHPs.push(h);
}
const _metalCount=_metalHPs.length||(isMetal?T:0);
const killOnly=solverOpeningReach(T,bat,canRound2,round2Cost,natural.planType,_metalCount);
if(killOnly===null){window._solverSolvable=_solverSearchIncomplete?null:false;return SOLVER_DASH;}
const fource=(!isMetal&&hexId)?pickBestFource(hexId):null,preferredFourceEls=fource&&getFourceEls(fource,[]),
canFilter=mon&&!isMetal&&useStats,singleNonMetal=mon&&T===1&&!isMetal,
stop=_solverVerdictMode?{on:true,gold:false}:null;
const prepared={partial:[],monGroups,killTargets,chars,useStats,blockRule,bat,canRound2,deferKillAll,_metalHPs,_metalCount};
const plan=(mode,fallback)=>{
const meta=mode==='kill'&&natural.planType!=='kill_all'?deriveSolverBattlePlan(monGroups,monId,mercyLv,true,levels,fieldMetal):natural;
const{planType}=meta,build=solverPlanBuild(prepared,meta);
const{walk}=build;
const assignmentSearch={hexId,mon,killTargets,targets,chars,bat,mercyLv};
const context={bat,chars,monGroups,useStats,multiPlayer,T,hexId,isMetal,mon,planType,killTargets,walk,assignmentSearch,fource,preferredFourceEls,canFilter,singleNonMetal,metalFallback,_offTargets:targets,stop};
context.genericSwapRanks=new Map();context._offRanks=new Map();context.raceMulQueue={queue:null,seen:new Set()};
if(solverFast)solverPlanSpeed(context,mode,g);
return{mode,fallback,build,context,rounds:[]};
};
let current;
const select=p=>{current=p;g.mode=p.mode;g.walk=p.context.walk;window._solverFallback=p.fallback;};
function*search(){
const filtered=yield*solverBattleStages(plan,select,g,natural,monGroups,targets,killOnly,canRound2,useStats);
if(!filtered.length){window._solverSolvable=_solverSearchIncomplete?null:false;return SOLVER_DASH;}
window._solverSolvable=true;
window._solverFallback=filtered.every(e=>e.fallback);
const ordering={filtered,useStats,planType:natural.planType,onlyMain:natural.onlyMain,metalFallback,stop,bat,hexId,_offTargets:targets,chars};
while(orderSolverEntries(ordering))yield;
return renderSolverRows({bat,useStats,chars,isMetal,targets:T?targets:null,isRound2:canRound2,filtered,blockRule});
}
const steps=search();
const finish=()=>{
let next=steps.next();
while(!solverFast&&!next.done)next=steps.next();
if(next.done)return next.value;
solverResumePoint(finish,stop,current,g);
return null;
};
return finish()||'';
}catch(e){return solverRenderFailed(e);}
finally{_solverGoldState=null;}
}
function solverNeutralLayouts(combo,party,memo,seen=new Map(),visit){
const enumerate=take=>forEachSolverAssignment(combo,party,assign=>{
const pattern=assign.map(a=>assign.indexOf(a)).join();
if(seen.has(pattern))return false;
seen.set(pattern,assign);
return!!take&&take(assign,pattern);
});
if(solverFast&&memo)return solverSavedLayouts(combo,memo,visit,enumerate);
enumerate(visit);
}
function calcSolverMinStat(combo,hexId,tensionMul,fource){
const mon=MONSTER_DB[hexId],mul=tensionMul||1;
if(!mon||!combo.length)return null;
const fEls=getFourceEls(fource);
const solve=memo=>{
const skills=combo.map(v=>lookupSkill(v.id));
const hp=mon.s[0],hpLow=monHpMin(hp),hits=combo.map(SolverActionGate.hits);
const reads=skills.map(sk=>solverConditionStatKeys(sk));
const sums=skills.map(sk=>sk&&sk.dmg&&_solverStatDomains.get(sk.dmg.st)&&_solverStatDomains.get(sk.dmg.st).sum?sk.dmg.st:null);
const evaluate=(ci,key,value)=>{
const sk=skills[ci],action=combo[ci];
let stats;
if(key&&sums[ci]===key)stats=cloneSolverConditionParty([{stats:MIN_STATS}],[{index:0,key}],[value])[0].stats;
else{stats={...(reads[ci].length>1?MIN_STATS:EXT_STATS)};if(key)stats[key]=value;}
const range=calcSkillDamage(sk,stats,hexId,fEls,actionPlus1(sk,action.equip),action.equip);
return range?{min:range.min*hits[ci],max:range.max*hits[ci],hit:range}:{min:0,max:0};
};
const damageAt=(ci,key,value)=>{
const sk=skills[ci],action=combo[ci];
if(!sk||action.at===0||solverFieldMetal&&isMetalExecutionAction(action))return{min:0,max:0};
if(key&&!reads[ci].includes(key)&&sums[ci]!==key){key=null;value=0;}
return memo?solverStatDamageTable(memo,ci,key,value,evaluate):evaluate(ci,key,value);
};
const boost=(damage,ci)=>solverActionDamage(skills[ci],hexId,fEls,damage.hit||{min:0,max:0},hits[ci],mul,99);
const boosted=memo?(damage,ci)=>solverTensionRecord(damage,ci,mul,boost):boost;
const total=(key,value)=>{
const sum={min:0,max:0};
for(let ci=0;ci<combo.length;ci++){const damage=damageAt(ci,key,value);sum.min+=damage.min;sum.max+=damage.max;}
return sum;
};
const gate=makeFinisherGate(combo);
let best=null;
for(let fi=0;fi<combo.length;fi++){
if(!gate(fi))continue;
const key=sums[fi]||reads[fi][0]||null,ceiling=sums[fi]?_solverStatDomains.get(key).sum.length*999:999;
const finish=saved=>{
if(!key){
const damage=boosted(damageAt(fi,null,0),fi);
return damage.min>=hp&&SolverActionGate.survivesBeforeHit(hits[fi],damage.head,hpLow)?{minS:0,capS:999,fixed:true}:null;
}
const sumAt=value=>memo?solverStatTotals(memo,key,value,total):total(key,value);
const gold=value=>{const fin=damageAt(fi,key,value);return sumAt(value).min-fin.min+boosted(fin,fi).min>=hp;};
const safe=value=>{const fin=damageAt(fi,key,value),chip=sumAt(value).max-fin.max;return chip<hpLow&&SolverActionGate.survivesBeforeHit(hits[fi],boosted(fin,fi).head,hpLow-chip);};
if(!saved){
const minimum=gold(ceiling)?binarySearchTrue(solverStatMin(key),ceiling,gold,'min'):-1;
if(minimum<0||!safe(minimum))return null;
saved={minS:minimum};
}
if(!memo||!best||saved.minS<=best.minS)saved.capS=binarySearchTrue(saved.minS,ceiling,safe,'max');
return saved;
};
const bounds=memo?solverStatFinisher(memo,key,fi,hits[fi],finish):finish();
if(!bounds)continue;
const candidate={key,fi,...bounds};
if(candidate.capS===undefined)candidate.capS=ceiling;
if(!best||candidate.minS<best.minS||(candidate.minS===best.minS&&candidate.capS>best.capS))best=candidate;
if(!key&&best.minS===0&&best.capS===999)break;
}
return best?best.fixed?{stat:null,min:0,finIdx:best.fi,fixedFinisher:true}:{stat:best.key,min:best.minS,finIdx:best.fi}:null;
};
return solverFast?solverStatEstimate(combo,hexId,mul,fEls,fource,solve):solve();
}
function solverConditionTrace(verified,record){
verified.pathSig=record.signature(verified);
if(!verified.actionResults)verified.actionResults=record.actions(verified);
delete verified.tape;
}
function solverCombinedStat(rows,assign,index,driver){
const domain=_solverStatDomains.get(driver);
const combined=domain&&!rows.some(o=>assign[o.ci]===index&&o.driver!==driver&&o.fields.some(([key])=>domain.sum.includes(key)));
return combined?domain:null;
}
function solverConditionVariables(combo,assign,targets,pathSig){
const readRows=signature=>{
const rows=[];
solverConditionStatUsage(combo,{assign,pathSig},targets,(ci,index,stats,sk)=>{
if(!stats.length)return;
const domain=sk.dmg&&_solverStatDomains.get(sk.dmg.st),driver=domain&&domain.sum?sk.dmg.st:null;
const fields=stats.map(key=>[key,solverStatMin(key,combo[ci].equip)]);
rows.push({ci,fields,driver});
if(signature)rows[rows.length-1].signature=signature(ci,stats,sk,fields,driver);
});
return rows;
};
const below=!!_solverGoldState&&!!_solverGoldState.below;
const build=rows=>{
const vars=solverVariablesFromRows(combo,assign,rows,below);
if(combo.length>SOLVER_ROUND_SIZE&&vars.length>1){
const groups=new Map();
vars.forEach((v,vi)=>{
if(v.keys)return;
const weapon=v.key==='atk'?combo[v.first].equip||solverDefaultEquip(lookupSkill(combo[v.first].id)):_solverStatDomains.get(v.key).weapon;
if(v.key!=='str'&&!(weapon&&SOLVER_WEAPON_INFO[weapon]))return;
solverMapEntry(groups,v.index,()=>[]).push(v.key==='str'?{vi,low:0,high:0,cap:false}:{vi,low:solverStatMin('atk',weapon)-_solverStatDomains.get('str').min,high:SOLVER_WEAPON_INFO[weapon].bonus,cap:true});
});
for(const list of groups.values())if(list.length>1)for(const p of list)for(const q of list){
if(p===q)continue;
const bonds=vars.bonds||(vars.bonds=[]),d=p.high-q.low;
bonds.push({i:p.vi,j:q.vi,d,cap:q.cap});
}
}
return vars;
};
return solverFast?solverConditionTemplates(combo,assign,targets,pathSig,below,readRows,build):build(readRows());
}
function solverConditionRegionKey(instances,decays,trace){
const hits=instances.map(t=>t.hex+'|'+t.hp+'|'+t.hpLow),needs=[];
for(const row of trace){
if(row.weaponRequirements)needs.push([row.ci,row.fourceOn,row.weaponRequirements]);
const decay=decays[row.ci];
for(let i=0;i<row.steps.length;i++){
const s=row.steps[i];
hits[s.index]+='/'+row.ci+','+row.fourceOn+','+(decay?Math.min(i+1,5):1)+','+s.execute+','+s.dead+','+s.killFloor+','+s.live;
}
}
return(needs.length?JSON.stringify(needs):'')+'#'+hits.sort().join(';');
}
function findVariableConditionProof(combo,targets,hexId,bat,assign,tensionMul,fourceEls,accept,runs,vars,goldOnly,defer,region,seed){
const party=NEUTRAL_PARTY(),sample=region&&region.proof,regions=sample&&new Map(),fates=solverFast&&combo.map(()=>[]);
const verify=(values,list)=>{
const candidate=values?cloneSolverConditionParty(party,vars,values):party,pairs=sample&&[];
const diagnostic=sample?{accept,kind:sample.fallbackKind,runs:list,pairs,fates}:{accept,runs:list,trace:[],fates};
const proof=verifySolverConditionParty(combo,targets,hexId,bat,candidate,assign,tensionMul,fourceEls,sample?sample.eggAssign:undefined,!sample,diagnostic,undefined,sample?sample.eggTargets:undefined);
solverProofReach=Math.max(solverProofReach,diagnostic.reachLast>=0?diagnostic.reachLast:Infinity);
if(!sample)return proof;
if(proof&&proof.rating===sample.rating&&proof.fallbackKind===sample.fallbackKind)for(const trace of pairs){
const key=solverConditionRegionKey(region.instances,region.decays,trace);
if(!regions.has(key))regions.set(key,{party:candidate,trace});
}
return null;
};
if(sample)verify(null,runs=[]);
const seek={runs,goldOnly:goldOnly||(!sample&&solverGoldFound()),defer,verify,seed},root={assign,party,seek,vars};
if(sample)root.eggAssign=sample.eggAssign;
const result=solveSolverConditionBounds(combo,targets,hexId,bat,root,tensionMul,fourceEls);
return sample?regions:result;
}
function solverConditionBlocked(combo,targets,hexId,bat,gate,state,goldOnly,below){
if((!solverFast||!state.done)&&!solverCandidateStructureOK(combo,{targets,priority:!below},gate)){state.tailRank=0;return true;}
const total=gate.total=groupTotal(targets);
if(!MONSTER_DB[hexId])return true;
const fource=findInlineFource(combo),fEls=gate.fEls=getFourceEls(fource);
return solverFast?solverConditionPruned(combo,targets,hexId,bat,gate,state,goldOnly,below,total,fource,fEls):!!gate.priority;
}
function solverProofLayouts(combo,targets,hexId,single,eggs,below,goldOnly,acceptActions,state,neutralMemo,accept){
if(solverFast)neutralMemo=solverNeutralProofMemo(combo,single,neutralMemo);
let best=null,reach=-1,sure=false;
const layouts=new Map(),neutral=neutralMemo?neutralMemo.party:NEUTRAL_PARTY(),hasEgg=eggs>0;
const failed=solverFast&&solverFailedLayouts(combo,single,acceptActions,hexId);
const desc=failed&&combo.map((v,ci)=>(ci===combo.length-1?'F':'')+(ci<SOLVER_ROUND_SIZE?1:2)+solverComboActionSignature([v],true)+'^'+combo.slice(0,ci).filter(x=>x.id===SKILL_ID.おうえん).length);
let first=null;
{
const reached=solverFast&&hasEgg&&new Map();
solverNeutralLayouts(combo,neutral,neutralMemo,layouts,(assign,pattern)=>{
const bundle=failed&&assign.reduce((p,a,ci)=>(p[a]+=desc[ci]+',',p),neutral.map(()=>'')).sort().join('|');
let diagnostic=null,vars;
if(hasEgg&&bundle&&failed.has(bundle)){layouts.set(pattern,{assign,diagnostic,bundle});return false;}
if(!solverFast||hasEgg||!first){
if(!first)vars=solverConditionVariables(combo,assign,targets);
const hasVariables=first?!!first.runs:!!vars.length,ways=reached?+hasVariables+solverEggReachKey(combo,assign,neutral):'';
diagnostic=reached&&reached.get(ways);
if(!diagnostic){
diagnostic=hasVariables?{runs:[]}:{};
const proof=accept(neutral,assign,diagnostic,neutralMemo);
reach=Math.max(reach,diagnostic.reachLast>=0?diagnostic.reachLast:Infinity);
if(proof){solverNoteGold(proof.rating);if(!best||getRankOrderValue(proof.rating)>getRankOrderValue(best.rating))best=proof;}
if(reached)reached.set(ways,diagnostic);
}
if(solverFast&&!first)first=diagnostic;
}
layouts.set(pattern,{assign,diagnostic,bundle,vars});
return best&&best.rating==='gold';
});
}
if(layouts.size&&(!best||goldOnly&&best.rating!=='gold')){
const firstLayout=layouts.values().next().value,live=(firstLayout.vars||solverConditionVariables(combo,firstLayout.assign,targets)).activeSlots;
state.fixed=!live;
const scanned=solverFast&&solverLayoutGroups(combo,neutral,hasEgg,live);
for(const[,{assign,diagnostic,bundle,vars:knownVars}]of layouts){
if(bundle&&failed.has(bundle))continue;
if(!live){if(bundle)failed.add(bundle);continue;}
if(scanned&&scanned(assign))continue;
const seed=solverFast&&goldOnly&&!below&&state.seeds?state.seeds.get(assign.join()):undefined;
if(solverFast&&seed===false&&solverGoldFound()){if(bundle)failed.add(bundle);reach=Infinity;continue;}
const vars=knownVars||solverConditionVariables(combo,assign,targets);
const limited=_solverSearchLimited;
_solverSearchLimited=false;
solverProofReach=-1;
const proof=accept(null,assign,diagnostic||first,null,vars,seed);
if(bundle&&!proof&&!_solverSearchLimited)failed.add(bundle);
if(solverFast){
reach=Math.max(reach,proof||_solverSearchLimited?Infinity:solverProofReach);
if(!proof&&!_solverSearchLimited&&!sure){
sure=true;
for(let ci=0;sure&&ci<SOLVER_ROUND_SIZE&&ci<combo.length;ci++)for(const v of vars)if(solverVarReads(v,assign[ci],solverConditionStatKeys(lookupSkill(combo[ci].id),false,combo,assign,ci))&&v.floor!==solverStatMin(v.key,combo[ci].equip,!below))sure=false;
}
}
_solverSearchLimited=_solverSearchLimited||limited;
if(!proof)continue;
if(!best||proof.rating==='gold')best=proof;
solverNoteGold(proof.rating);
if(proof.rating==='gold')break;
}
}
if(solverFast&&!best)solverLayoutPrefix(state,combo,targets,layouts,reach,sure);
return best;
}
function solverRegionTrend(sk,action,hex,on,fEls,single,vars){
const m=MONSTER_DB[hex],dm=sk.dmg,w=action.equip||solverDefaultEquip(sk);
const physical=!dm&&!sk.fixedDmg&&single>=0&&(vars[single].key==='atk'||!!_solverStatDomains.get(vars[single].key).weapon)&&SOLVER_WEAPON_INFO[w]&&SOLVER_WEAPON_INFO[w].ready&&vars[single].floor>=solverStatMin('atk',w);
const rising=m&&!METAL_ONLY_WEAPONS.has(action.equip)&&(!sk.el||m.s[sk.el]>=0)&&(!on||!fEls||fEls.every(el=>m.s[el]>=0))&&
(physical&&!(sk.mul<0)||dm&&dm.st!=='stat'&&dm.rises);
return rising&&(physical?m.s:true);
}
function solverRegionDrops(t,part,whole,rising){
const list=[];
if(rising!==true)for(const ratio of SOLVER_DEF_RATIOS){
const at=Math.floor(rising[2]/ratio)+1;
if(at>whole.lo&&at<=whole.hi&&t.at(at)[part]<t.at(at-1)[part])list.push(at);
}
return list;
}
function solverSliceRange(list,target,values,b,lo,hi,limits,directionAt){
const moving=[];
for(const c of list){
const direction=c.any?0:directionAt(c,target);
if(direction||c.any&&c.any.some(x=>directionAt(x,target))){
if(direction&&direction!==3&&c.expr.every(x=>!x.term.depends.includes(target)||x.term.single===target&&x.term.rising&&x.part!=='gain'&&!x.term.dip(x.part,b))){
const fits=value=>{values[target]=value;return limits(c,null,values);};
if((c.op==='ge')===(direction===1)){
if(!fits(lo)){if(!fits(hi)){hi=lo-1;break;}lo=binarySearchTrue(lo+1,hi,fits,'min');}
}else if(!fits(hi)){if(!fits(lo)){hi=lo-1;break;}hi=binarySearchTrue(lo,hi-1,fits,'max');}
}else moving.push(c);
}else if(!limits(c,null,values)){hi=lo-1;break;}
}
return{lo,hi,moving};
}
function solverRegionAxisLimit(c,vars,meets){
const vi=c.axis,x=c.expr[0],t=x.term;
const span={lo:vars[vi].floor,hi:vars[vi].ceiling||999};
if(t.dip(x.part,span))c.axis=-1;
else{
c.lower=(c.op==='ge')===(x.sign>0);
c.limitAt=binarySearchTrue(span.lo,span.hi,n=>meets(c,x.sign*t.at(n)[x.part]),c.lower?'min':'max');
}
}
function solverIdleAxes(vars,skills,combo,proof,instances,terms,term){
let idleAxes=0;
for(let i=0;i<vars.length;i++){
const v=vars[i],ci=v.first,sk=skills[ci];
if(v.keys||v.key==='str'||!sk||!sk.dmg||!sk.dmg.rises||!sk.el||sk.dmg.st!==v.key||sk.target!=='S'||SolverActionGate.hits(combo[ci])!==1)continue;
if(combo.some((x,k)=>k!==ci&&x.at>0&&solverVarReads(v,proof.assign[k],solverConditionStatKeys(skills[k],false,combo,proof.assign,k))))continue;
if(instances.every(t=>{const d=terms[term(ci,t.hex,false)];return d.rising&&d.single===i&&d.at(v.floor).min>=t.hp&&d.at(v.floor).hitmin>0;}))idleAxes|=1<<i;
}
return idleAxes;
}
function solverSearchConditionRegions(combo,targets,hexId,bat,proof,tensionMul,fourceEls,accept,defer,vars,seek,below,verify){
const skills=combo.map(v=>lookupSkill(v.id)),decays=skills.map(sk=>!!sk&&atkDecay(sk));
const fource=findInlineFource(combo),fEls=getFourceEls(fource,fourceEls);
const release=!solverFieldMetal&&targets.length===1&&combo[combo.length-1].id===SKILL_ID.みのがす;
const wide=()=>vars.map(v=>({lo:v.floor,hi:v.ceiling||999})),tag=x=>x.t+x.part+x.sign;
const{instances,uniqueHexes}=buildSimInstances(targets,true),terms=[],termRows=solverFast&&combo.map(()=>Object.create(null)),termInputs=solverFast&&[];
let constraints=[];
const valuesOf=party=>vars.map(v=>v.keys?getDamageStat(v.key,party[v.index].stats):party[v.index].stats[v.key]!==undefined?party[v.index].stats[v.key]:party[v.index].stats.atk);
let reference=valuesOf(proof.party);
const term=(ci,hex,on,mul=(proof.eggAssign||{})[ci]||1,order)=>{
const n=decays[ci]?Math.min(order||1,5):1;
const row=termRows&&termRows[ci],slots=row&&(row[hex]||(row[hex]=[]));
const key=mul===1?n+(on?5:0):mul+'|'+!!on+'|'+n,saved=slots?slots[key]:undefined;
if(saved!==undefined)return saved;
const action=combo[ci],sk=skills[ci],ai=proof.assign[ci],metal=solverFieldMetal&&isMetalHex(hex);
let input=termInputs&&termInputs[ci];
if(!input){
const keys=solverConditionStatKeys(sk,false,combo,proof.assign,ci);
const depends=solverIndicesOf(vars,v=>solverVarReads(v,ai,keys));
input={keys,depends,hits:SolverActionGate.hits(action)};
if(termInputs)termInputs[ci]=input;
}
const keys=metal?[]:input.keys,depends=metal?[]:input.depends,hits=input.hits;
const lv=proof.party[ai].lv,single=depends.length===1?depends[0]:-1;
const sumVar=single>=0&&vars[single].keys?[{index:0,key:vars[single].key}]:null,actor=sumVar?[proof.party[ai]]:null;
const total=depends.length>1&&!!sk.dmg&&!!(_solverStatDomains.get(sk.dmg.st)||{}).sum;
const rising=solverRegionTrend(sk,action,hex,on,fEls,single,vars);
const t={depends,single,total,rising,span(box){
if(single>=0)return box[single];
let lo=0,hi=0;
for(const i of depends){lo+=box[i].lo;hi+=box[i].hi;}
return{lo,hi};
},at(value){
if(single>=0)return this.read(null,null,false,value);
const probe=[];
let extra=value;
for(const i of depends)extra-=vars[i].floor;
for(const i of depends){const share=Math.min((vars[i].ceiling||999)-vars[i].floor,extra);probe[i]=vars[i].floor+share;extra-=share;}
return this.read(probe);
},read(values,box,upper,key=0){
if(single>=0){if(values)key=values[single];else if(box)key=upper?box[single].hi:box[single].lo;}
const stats=sumVar?cloneSolverConditionParty(actor,sumVar,[key])[0].stats:{...proof.party[ai].stats};
if(single>=0&&!sumVar)stats[vars[single].key]=key;
else if(single<0)for(const i of depends)stats[vars[i].key]=values?values[i]:upper?box[i].hi:box[i].lo;
return t.damage(stats);
},damage(stats){
const d=skillDamagePerHit(sk,action,hex,stats,on?fEls:null,n);
const t=solverActionDamage(sk,hex,on?fEls:null,d,hits,mul,lv);
const off=on&&!sk.el&&solverActionDamage(sk,hex,null,skillDamagePerHit(sk,action,hex,stats,null,n),hits,mul,lv);
return{min:t.min,max:t.max,head:t.head,hitmin:d.min,hitmax:d.max,none:d.none?1:0,plus:d.plus1Eff||0,gain:off&&(t.min>off.min||t.max>off.max)?1:0};
},drops(part,whole){
if(rising&&(part!=='gain'||!on||sk.el))return solverRegionDrops(this,part,whole,rising);
const list=[];
for(let value=whole.lo,last=-Infinity;value<=whole.hi;value++){
const now=this.at(value)[part];
if(now<last)list.push(value);
last=now;
}
return list;
},dip(part,b){
const list=this.drops(part,b);
for(let i=0;i<list.length;i++)if(list[i]>b.lo&&list[i]<=b.hi)return list;
return null;
}};
if(solverFast)solverTermMemo(t,sk,action,hex,hits,on,fEls,mul,n,keys,vars,proof.party[ai].stats,sumVar,seek||release||solverFieldMetal&&combo[0].metalFirst,wide);
else t.symbol=ci+':'+hex+':'+key;
terms.push(t);if(slots)slots[key]=terms.length-1;return terms.length-1;
};
const directionAt=(c,i)=>c.directions>>>(2*i)&3;
const ready=c=>{
let fixed=0,directions=0;
for(let xi=c.expr.length-1;xi>=0;xi--){
const x=c.expr[xi],t=terms[x.t];x.term=t;
for(const vi of t.depends)directions|=(x.sign>0?1:2)<<(2*vi);
if(!t.depends.length){fixed+=x.sign*t.read(reference)[x.part];c.expr.splice(xi,1);}
}
c.directions=directions;
c.rhs-=fixed;
if(c.expr.length===1&&c.expr[0].term.single>=0&&(seek||c.expr[0].term.rising&&c.expr[0].part!=='gain'))c.axis=c.expr[0].term.single;
return c;
};
const bonds=[],values0=solverFast&&[];
const valueTerm=vi=>{
if(values0&&values0[vi]!==undefined)return values0[vi];
const t={depends:[vi],single:vi,total:false,rising:true,span(box){return box[vi];},at(x){return{val:x};},read(point,box,upper){return this.at(point?point[vi]:upper?box[vi].hi:box[vi].lo);},dip(){return false;}};
if(solverFast)solverTermMemo(t);
terms.push(t);
if(values0)values0[vi]=terms.length-1;
return terms.length-1;
};
if(vars.bonds)for(const{i,j,d,cap}of vars.bonds){
const gap=ready({expr:[{t:valueTerm(i),part:'val',sign:1},{t:valueTerm(j),part:'val',sign:-1}],op:'le',rhs:d});
bonds.push(cap?{implied:d>=0?gap:null,any:[gap,ready({expr:[{t:valueTerm(j),part:'val',sign:1}],op:'ge',rhs:999})]}:gap);
}
const fin=solverFinalActionIndex(combo,true),finSk=skills[fin];
const finKeys=finSk&&['A','G'].includes(SolverActionGate.targetKind(finSk))&&!isSolverNonDamageRemoval(combo[fin])&&solverConditionStatKeys(finSk,false,combo,proof.assign,fin),lead=finKeys?vars.findIndex(v=>solverVarReads(v,proof.assign[fin],finKeys)):-1;
const part=(c,x,box,point)=>{
const t=x.term,upper=(c.op==='ge')===(x.sign>0);
if(seek&&!point){
if(t.single<0&&!t.total){if(t.depends.some(vi=>box[vi].lo<box[vi].hi))return null;}
else{
const b=t.span(box),drops=b.lo<b.hi&&t.dip(x.part,b);
if(drops){
let far=t.at(upper?b.hi:b.lo)[x.part];
for(const at of drops)if(at>b.lo&&at<=b.hi){
const value=t.at(upper?at-1:at)[x.part];
far=upper?Math.max(far,value):Math.min(far,value);
}
return x.sign*far;
}
}
}
return x.sign*t.read(point,box,upper)[x.part];
};
const endpoints=[];
const meets=(c,value)=>c.op==='ge'?value>=c.rhs:value<=c.rhs;
const limits=(c,box,point,pair)=>{
if(c.all||c.open===false)return!!c.all;
if(c.axis>=0&&c.limitAt!==undefined){const i=c.axis;return c.lower?(point?point[i]:box[i].hi)>=c.limitAt:(point?point[i]:box[i].lo)<=c.limitAt;}
if(c.any)return c.any.some(x=>limits(x,box,point));
let value=0;
for(const x of c.expr){const v=part(c,x,box,point);if(v===null)return true;if(pair)endpoints[x.term.single]=v;value+=v;}
return meets(c,value);
};
const propagate=(box,dirty=-1)=>{
let changed=dirty;
while(changed){
dirty=changed;changed=0;
constraint:for(const original of constraints){
if(original.all||dirty!==-1&&!original.any&&!(original.directions&dirty))continue;
let c=original,pair=false,left,right;
if(original.any){
c=null;
for(const option of original.any){
if(!limits(option,box))continue;
if(c)continue constraint;
c=option;
}
if(!c)return null;
}else{
pair=c.expr.length===2&&(left=c.expr[0].term.single)>=0&&(right=c.expr[1].term.single)>=0&&left!==right;
if(!limits(c,box,null,pair))return null;
}
if(c.axis>=0){
const vi=c.axis,b=box[vi];
if(c.limitAt===undefined)solverRegionAxisLimit(c,vars,meets);
if(c.axis>=0){
if(c.lower&&b.lo<c.limitAt){b.lo=c.limitAt;dirty|=changed|=3<<(2*vi);}
else if(!c.lower&&b.hi>c.limitAt){b.hi=c.limitAt;dirty|=changed|=3<<(2*vi);}
continue;
}
}
for(let j=0,n=pair?2:vars.length;j<n;j++){
const vi=pair?(j?Math.max(left,right):Math.min(left,right)):j;
const direction=directionAt(c,vi);
if(!direction||direction===3)continue;
const lower=(c.op==='ge')===(direction===1),b=box[vi];
if(b.lo===b.hi||!pair&&seek&&c.expr.some(x=>x.term.single<0&&!x.term.total&&x.term.depends.includes(vi)))continue;
let rest=0,first=null,more=false,dip=false;
if(pair){
first=c.expr[vi===left?0:1];rest=endpoints[vi===left?right:left];
if(seek)dip=first.term.dip(first.part,b);
}else for(const x of c.expr){
const t=x.term;
if(t.single===vi||t.single<0&&t.depends.includes(vi)){
if(first)more=true;else first=x;
if(seek&&!dip)dip=t.dip(x.part,t.span(box));
}else{
const v=part(c,x,box);
if(v===null){rest=null;break;}
rest+=v;
}
}
if(rest===null)continue;
const single=!more&&first.term.single===vi;
const possible=value=>{
if(single)return meets(c,rest+first.sign*first.term.at(value)[first.part]);
const lo=b.lo,hi=b.hi;b.lo=value;b.hi=value;
let sum=rest;
if(!more){
const v=part(c,first,box);
sum=v===null?null:sum+v;
}else for(const x of c.expr)if(x.term.depends.includes(vi)){
const v=part(c,x,box);if(v===null){sum=null;break;}sum+=v;
}
b.lo=lo;b.hi=hi;
return sum===null||meets(c,sum);
};
if(dip){
let lo=b.lo,hi=b.hi;
if(single){
const drops=dip;
let left=-1,right;
for(let i=0,from=lo;;i++){
const to=i<drops.length?Math.min(b.hi,drops[i]-1):b.hi;
if(to<from)continue;
if(possible(lower?to:from)){
if(left<0){lo=from;left=to;}
right=from;hi=to;
}
if(to===b.hi)break;
from=to+1;
}
if(left<0)return null;
if(lower&&lo<left&&!possible(lo))lo=binarySearchTrue(lo+1,left,possible,'min');
else if(!lower&&hi>right&&!possible(hi))hi=binarySearchTrue(right,hi-1,possible,'max');
}else{
while(lo<=hi&&!possible(lo))lo++;
while(hi>lo&&!possible(hi))hi--;
if(lo>hi)return null;
}
if(lo>b.lo||hi<b.hi){b.lo=lo;b.hi=hi;dirty|=changed|=3<<(2*vi);}
continue;
}
if(lower&&!possible(b.lo)){
const value=binarySearchTrue(b.lo,b.hi,possible,'min');
if(!possible(value))return null;
b.lo=value;dirty|=changed|=3<<(2*vi);
}else if(!lower&&!possible(b.hi)){
const value=binarySearchTrue(b.lo,b.hi,possible,'max');
if(value<b.lo)return null;
b.hi=value;dirty|=changed|=3<<(2*vi);
}
}
}
}
return box;
};
const quota=solverFast&&solverCaps.bounds&&solverCaps.bounds();
let boundsExhausted=false;
const passes=values=>constraints.every(c=>limits(c,null,values));
const replayData=solverFast&&!seek&&solverRegionMemo(vars,passes);
let record;
const checked=(values,replay=true)=>{
if(below&&constraints.length&&values.every((x,i)=>x>=below[i]))return null;
if(seek)return passes(values);
if(replayData){
const prior=replayData.check(constraints,values,replay);
if(prior!==undefined)return prior;
}else if(!replay)return passes(values);
else if(!passes(values))return null;
if(quota&&quota.replay()){boundsExhausted=true;return null;}
const point=verify(values,record);
if(point&&record.open)point.tape=record.tape;
if(replayData)replayData.store(point,record.open);
if(quota&&quota.reject(point))boundsExhausted=true;
return point;
};
let contour,idleAxes;
const tables=solverFast&&new Map();
const feasible=solverFast&&(box=>solverRegionFeasible(box,tables,constraints,contour,vars,tag,meets));
const copyBox=(box,axis,lo,hi)=>box.map((b,i)=>i===axis?{lo,hi}:{lo:b.lo,hi:b.hi});
const find=(input,run=solverFast?{nodes:0,path:[],cut:-1,limit:Infinity}:null,dirty)=>{
if(boundsExhausted)return null;
if(quota&&quota.spent()){boundsExhausted=true;return null;}
if(solverFast&&++run.nodes>run.limit){run.over=true;return null;}
const box=propagate(input,dirty);if(!box)return null;
if(solverFast&&seek&&run.nodes===1)contour=box;
const key=solverFast&&run.done&&box.map(b=>b.lo+':'+b.hi).join();if(key&&run.done.has(key))return null;
if(below&&constraints.length&&box.every((b,i)=>b.lo>=below[i]||bonds.some(c=>{
const gap=c.any&&c.any[0];
return gap&&gap.expr[1].term.single===i&&Math.min(999,box[gap.expr[0].term.single].lo-gap.rhs)>=below[i];
})))return null;
const steer=seek?constraints.reduce((m,c)=>m|c.directions,0):0,moving=i=>(steer>>>(2*i)&3)!==0;
const candidate=seek?box.map((b,i)=>Math.max(b.lo,Math.min(b.hi,reference[i]))):box.map(b=>b.lo);
if(solverFast&&seek&&bonds.length&&!below&&run.nodes===1&&!solverRegionLinked(vars,constraints,moving,candidate,limits))return null;
if(seek&&below&&constraints.length&&candidate.every((x,i)=>x>=below[i])){const free=box.findIndex((b,i)=>b.lo<below[i]&&!moving(i));if(free>=0)candidate[free]=box[free].lo;}
if(checked(candidate))return candidate;
if(seek&&box.some((b,i)=>candidate[i]!==b.lo&&moving(i))){
const low=box.map((b,i)=>moving(i)?b.lo:candidate[i]);if(checked(low))return low;
}
if(idleAxes===undefined&&!seek&&!solverFieldMetal&&!accept)idleAxes=solverIdleAxes(vars,skills,combo,proof,instances,terms,term);
let vi=-1,width=0;
box.forEach((b,i)=>{if(b.hi-b.lo>width&&(seek?moving(i):!(idleAxes>>i&1))){vi=i;width=b.hi-b.lo;}});
if(vi<0)return null;
if(solverFast&&run.reach===undefined)run.reach=box.reduce((n,b)=>n+Math.ceil(Math.log2(b.hi-b.lo+1)),0);
if(solverFast&&(run.nodes>run.reach||!seek&&run.nodes===1&&tables.layout&&tables.layout.contour===contour)&&!feasible(box)){let k=run.path.length;while(k>0&&!feasible(run.path[k-1]))k--;run.cut=k<run.path.length?k:-1;return null;}
if(solverFast&&run.nodes>run.reach&&!run.plain){
const hit=solverSplitConstraint(run,constraints,limits,box,find,copyBox);
if(hit!==undefined)return hit;
}
const mid=(box[vi].lo+box[vi].hi)>>1;
if(run)run.path.push(box);
const found=find(copyBox(box,vi,box[vi].lo,mid),run,3<<(2*vi));
if(found||run&&(run.over||run.cut>=0&&run.cut<run.path.length)){if(run)run.path.pop();if(key&&!found&&!run.over)run.done.add(key);return found;}
if(run)run.cut=-1;
const result=find(copyBox(box,vi,mid+1,box[vi].hi),run,3<<(2*vi));
if(run)run.path.pop();
if(key&&!result&&!run.over)run.done.add(key);
return result;
};
if(seek){
let lastNode=0;
const span=wide(),heads=new Map(),links=[0],through=[],hexes=uniqueHexes.filter(hex=>!(solverFieldMetal&&isMetalHex(hex))&&MONSTER_DB[hex]);
const fourceAt=fource?combo.indexOf(fource):-1,lit=ci=>!!fEls&&fEls.length>0&&ci>fourceAt;
const not=rule=>{
if(rule.no)return rule.no;
const opposite={expr:rule.expr,op:'le',rhs:rule.rhs-1,directions:rule.directions,axis:rule.axis,range:rule.range};
if(solverFast)rule.no=opposite;
return opposite;
};
const child=(node,label)=>{
const branch=solverMapEntry(heads,label);
let id=branch.get(node);
if(id===undefined){branch.set(node,id=++lastNode);links[id]=through[node]?node:links[node];}
return id;
};
let values,found=null,spare=null,pointId=0;
const parents=[0],sumTerms=[],sumNext=solverFast&&[],variableSums=solverFast&&[false],hits=combo.map(SolverActionGate.hits),removal=combo.map(v=>isSolverNonDamageRemoval(v));
const verified=solverFast&&new Set([reference.join()]),seed=solverFast&&seek.seed&&!verified.has(seek.seed.join())&&bonds.every(c=>limits(c,null,seek.seed))&&seek.seed;
if(seed)reference=seed;
const pending=seek.defer,checks=solverFast&&[],steps=[],sums=instances.map(()=>0);
let used=0;
const make=(termId,part,rhs,sum,sign,last,range,atoms,damageParts)=>{
const expr=[];
let at=sum,t=termId,p=last;
for(;;){
if(atoms){
const slot=t*16+damageParts[p]*2+(sign>0?1:0);
expr.push(atoms[slot]||(atoms[slot]={t,part:p,sign,term:terms[t]}));
}else expr.push({t,part:p,sign});
if(!at)break;
t=sumTerms[at];at=parents[at];p=part;
}
expr.reverse();
const rule={expr,op:'ge',rhs,rawRhs:rhs,range};
if(!atoms)rule.symbol=expr.map(x=>terms[x.t].symbol+','+x.part).join(';')+'|'+sign+'|'+rhs;
return ready(rule);
};
const query=solverFast&&solverDecisionRules(make,limits),cuts=solverFast&&solverRegionCuts();
const test=(list,termId,part,rhs,sum=0,sign=1,last=part)=>{
const rule=query?query(termId,part,rhs,sum,sign,last,values,pointId):make(termId,part,rhs,sum,sign,last);
const d=checks?checks[used]||(checks[used]={}):{};
used++;d.rule=rule;d.held=query?rule.held:limits(rule,null,values);d.skip=d.maybe=false;d.also=null;
if(list&&rule.expr.length){
for(let k=0;k<list.length;k++)if(query?list[k].rule===rule:list[k].rule.symbol===rule.symbol)return d;
list.push(d);
}
return d;
};
const kind=(list,t,fatal)=>{
if(!terms[t].depends.length)return;
const hit=test(list,t,'hitmin',1),any=(!hit.held||fatal)&&test(hit.held?null:list,t,'hitmax',1),plus=terms[t].read(values).plus;
if(hit.held&&plus)test(list,t,'hitmin',-plus,null,-1);
if(fatal&&hit.held)hit.also=not(any.rule);
else if(fatal&&!any.held)any.skip=true;
test(list,t,'none',1);
};
const stepsOf=(run,shared)=>{
const trace=run.trace;
if(!solverFast)steps.length=0;
let n=0;
if(shared)while(n<steps.length&&steps[n].row&&steps[n].row===trace[n*2+1]&&steps[n].end)n++;
if(n){
const prev=steps[n-1];
for(let k=0;k<sums.length;k++)sums[k]=prev.sums[k];
used=prev.used;
}else{used=0;sums.fill(0);}
for(let ri=2*n;ri<trace.length;ri+=2){
const pre=trace[ri],ci=pre.ci,action=combo[ci],row=trace[ri+1];
if(!run.fource&&run.rejectAt>=0&&ci>run.rejectAt)break;
const step=steps[n]||(steps[n]={list:[],gains:fource?[]:null,sums:[]});
n++;step.ci=ci;step.head=pre.head;step.end=0;step.row=null;
step.list.length=0;
if(fource)step.gains.length=0;
for(let k=0;k<pre.targets.length;k++)kind(step.list,term(ci,instances[pre.targets[k]].hex,pre.fourceOn,1,k+1),pre.pre>1);
if(!row)break;
for(let k=0;k<row.steps.length;k++){
const s=row.steps[k];
if(s.execute)continue;
const inst=instances[s.index],t=term(ci,inst.hex,row.fourceOn,run.egg&&run.egg[ci]||1,k+1),sum=sums[s.index];
if(fource&&row.fourceOn&&terms[t].read(values).hitmin>0&&solverEggCanBenefit(action,[inst],null,1))test(step.gains,t,'gain',1);
const variable=!variableSums||variableSums[sum]||terms[t].depends.length>0;
if(variable||hits[ci]>1){
const[A,V,D,K,F]=s.fate,U=V||seek.goldOnly;
const full=hits[ci]>1&&test(step.list,t,'max',1-inst.hpLow,sum,-1,'head');
if(full&&F){if(!full.held)break;full.skip=true;}
const dead=test(step.list,t,'min',inst.hp,sum);
const loose=test(dead.held?null:step.list,t,'max',inst.hpLow,sum);
if(!seek.goldOnly&&!dead.held&&loose.held&&ci===combo.length-1&&!removal[ci])test(step.list,t,'max',inst.killFloor);
const kill=!removal[ci]&&(dead.held||D!==K)&&test(dead.held?step.list:null,t,'min',inst.killFloor);
if(dead.held){
if(loose?U&&A:A)dead.skip=true;
else if(loose&&(U||A))dead.also=U?not(loose.rule):loose.rule;
if(loose&&pending&&!V)dead.maybe=true;
if(kill&&(kill.held?K:D))kill.skip=true;
}else{
if(kill?D&&K:D)dead.skip=true;
else if(kill&&(D||K))dead.also=K?kill.rule:not(kill.rule);
if(loose&&(loose.held?A:U))loose.skip=true;
if(loose&&pending&&!loose.held&&!V)loose.maybe=true;
}
}
const next=sumNext&&(sumNext[sum]||(sumNext[sum]=[]));
let id=next?next[t]:undefined;
if(id===undefined){id=parents.length;if(next)next[t]=id;parents.push(sum);sumTerms[id]=t;if(variableSums)variableSums[id]=variable;}
sums[s.index]=id;
}
if(shared&&ri+2<trace.length){
for(let k=0;k<sums.length;k++)step.sums[k]=sums[k];
step.used=used;step.row=row;
}
}
steps.length=n;
};
const walk=(list,state,todo,grow)=>{
const known=state.known;
for(const d of list){
const rule=d.rule;
const key=solverFast?rule:rule.symbol;
if(known&&known.has(key))continue;
const parent=state.node,trail=through[parent]?parent:links[parent];
const edges=!solverFast&&solverMapEntry(heads,'rule:'+key);
let edge=edges?edges.get(parent):rule.from===parent?rule.edge:rule.edges&&rule.edges.get(parent);
const fresh=edge===undefined;
if(fresh){
edge=lastNode+1;lastNode+=2;
if(edges)edges.set(parent,edge);
else if(rule.from===undefined){rule.from=parent;rule.edge=edge;}
else(rule.edges||(rule.edges=new Map())).set(parent,edge);
}
const held=+d.held,node=edge+1-held,gold=fresh&&!d.skip,opposite=not(rule),turn=held?opposite:rule;
if(solverFast){
if(gold&&(turn.open===undefined?turn.open=limits(turn,span):turn.open))todo.push({trail,turn,also:d.also,node});
if(turn.open===false)(held?rule:opposite).all=true;
if(d.maybe&&turn.open!==false)pending.maybeOrange=true;
}else{
if(gold)todo.push({trail,turn,also:d.also,node});
if(d.maybe&&limits(turn,span))pending.maybeOrange=true;
}
through[state.node=edge+held]=held?rule:opposite;
links[state.node]=trail;
if(grow)known.add(key);
}
};
let complete=false,checkAll=solverFast&&release&&!accept&&seek.goldOnly&&'eggAssign'in proof;
const explore=job=>{
if(found||complete||boundsExhausted)return;
constraints.length=0;
for(let link=job.trail;link;link=links[link])constraints.push(through[link]);
if(job.turn)constraints.push(job.turn);
if(job.also)constraints.push(job.also);
if(cuts&&solverDecisionCuts(constraints,cuts,meets)){if(quota&&quota.spent())boundsExhausted=true;return;}
for(const c of bonds)constraints.push(c);
values=find(copyBox(span));
if(!values)return;
pointId++;
let runs=seek.runs,got=null;
if(job.turn||job.seed){
if(verified){
const key=values.join();
if(verified.has(key))return;
verified.add(key);
}
runs=[];got=seek.verify(values,runs);
}
const todo=[];
if(got&&(!seek.goldOnly||got.rating==='gold')){found=got;return;}
spare=spare||got;
if(checkAll&&runs.length&&runs.every(r=>r.rejectAt===-1)){
checkAll=false;
if(solverReleaseComplete(combo,skills,instances,fource,hexId)){complete=true;return;}
}
for(const low of runs){
if(!solverFast){terms.length=0;parents.length=1;}
const egg=low.egg,state={node:child(0,egg?JSON.stringify(egg):'0'),known:egg?new Set():null};
if(egg){
const lead=[];
for(const ci in egg)for(const hex of hexes)kind(lead,term(+ci,hex,lit(+ci),1),runs.shaky[ci]&&targets.every(t=>t.hex===hex));
walk(lead,state,todo,true);
}
stepsOf(low,solverFast&&runs.length>1);
for(const step of steps){
if(low.rejectAt>=0&&step.ci>low.rejectAt)break;
if(!step.end){state.node=child(state.node,step.head);walk(step.list,state,todo);step.end=state.node;}
state.node=step.end;
}
if(low.fource)for(const step of steps)walk(step.gains,state,todo);
if(low.open&&pending&&seek.goldOnly)pending.maybeOrange=true;
}
for(let k=todo.length-1;k>=0;k--)if(!through[todo[k].node])explore(todo[k]);
};
explore(seed?{seed:true}:{});
if(solverFast)solverSearchCapped(boundsExhausted);
return found||spare;
}
const trace=proof.trace||[],cumulative=instances.map(()=>[]);
const expression=(ids,part)=>ids.map(t=>({t,part,sign:1}));
const knownConstraints=solverFast&&new Set(),compiled=replayData&&replayData.compiled;
const add=(expr,op,rhs)=>{
let key;
if(knownConstraints){
if(op===undefined)key=JSON.stringify(expr);
else{key=op+rhs;for(const atom of expr)key+='|'+tag(atom);}
if(knownConstraints.has(key))return;
knownConstraints.add(key);
}
let c=compiled&&compiled.get(key);
if(!c){
c=op===undefined?expr:{expr,op,rhs};
if(c.any){for(const option of c.any)ready(option);}else ready(c);
if(compiled)compiled.set(key,c);
}
constraints.push(c);
};
const compile=trace=>{
constraints=[];if(knownConstraints)knownConstraints.clear();
for(const list of cumulative)list.length=0;
for(const row of trace){
const ci=row.ci,multiHit=SolverActionGate.hits(combo[ci])>1;
for(const alternatives of row.weaponRequirements||[])add({any:alternatives.map(c=>({expr:[{t:term(ci,c.hex,row.fourceOn,undefined,c.order),part:c.part,sign:1}],op:c.op,rhs:c.rhs}))});
for(let k=0;k<row.steps.length;k++){
const step=row.steps[k];
if(step.execute)continue;
const i=step.index,inst=instances[i],t=term(ci,inst.hex,row.fourceOn,undefined,k+1);
const d=terms[t].read(reference);
if(step.killFloor!==undefined)add([{t,part:step.dead?'min':'max',sign:1}],'ge',step.killFloor);
add([{t,part:d.hitmin>0?'hitmin':'hitmax',sign:1}],d.hitmin>0?'ge':'le',d.hitmin>0?1:0);
if(multiHit)add([...expression(cumulative[i],'max'),{t,part:'head',sign:1}],'le',inst.hpLow-1);
cumulative[i].push(t);
if(step.dead)add(expression(cumulative[i],'min'),'ge',inst.hp);
else if(step.killFloor!==undefined){
add(expression(cumulative[i],'max'),'ge',inst.hpLow);
add(expression(cumulative[i],'min'),'le',inst.hp-1);
}else add(expression(cumulative[i],'max'),'le',inst.hpLow-1);
}
}
if(fource){
const rows=trace,killed=new Set(),gains=[];
for(const row of rows)for(const step of row.steps)if(!step.execute&&step.killFloor!==undefined)killed.add(step.index);
for(const row of rows)if(row.fourceOn)row.steps.forEach((step,k)=>{if(!step.execute&&killed.has(step.index))gains.push({expr:[{t:term(row.ci,instances[step.index].hex,true,undefined,k+1),part:'gain',sign:1}],op:'ge',rhs:1});});
if(gains.length)add({any:gains});
}
for(const c of bonds)constraints.push(c);
};
const enlist=r=>{
reference=valuesOf(r.party);
compile(r.trace);
return{list:constraints,fan:r.trace.reduce((n,row)=>row.ci===fin?Math.max(n,row.targets.length):n,0)};
};
const regs=[!vars.length&&solverFieldMetal&&!below?{list:[]}:enlist({party:proof.party,trace})];
record={open:true};
const use=r=>{constraints=r.list;contour=r.root;};
use(regs[0]);
const whole=()=>propagate(wide());
regs[0].root=whole();
if(!regs[0].root)return null;
const bounds=[],witnesses=[],spans=vars.map(()=>[]);
const unite=(list,offset)=>{
const ranges=[];
const sorted=offset===undefined?list.slice().sort(solverOrder.low):list;
for(let i=0;i<sorted.length;i++){
if(!sorted[i])continue;
const lo=offset===undefined?sorted[i].lo:offset+i,hi=offset===undefined?sorted[i].hi:lo,last=ranges[ranges.length-1];
if(last&&lo<=last.hi+1)last.hi=Math.max(last.hi,hi);
else ranges.push({lo,hi});
}
return ranges;
};
const extend=(vi,region)=>{
const root=region.root;
use(region);
if(solverFast&&region!==regs[0]){
const free=[];let at=root[vi].lo;
for(const s of spans[vi]){if(s.lo>at)free.push({lo:at,hi:Math.min(s.lo-1,root[vi].hi)});at=Math.max(at,s.hi+1);}
if(at<=root[vi].hi)free.push({lo:at,hi:root[vi].hi});
if(!free.some(f=>f.lo<=f.hi&&find(copyBox(root,vi,f.lo,f.hi),undefined,3<<(2*vi))))return true;
}
const extreme=upper=>{
let lo=root[vi].lo,hi=root[vi].hi,witness;
if(lo<hi){
const edge=upper?hi:lo,at=propagate(copyBox(root,vi,edge,edge),3<<(2*vi));
const direct=solverFieldMetal&&combo[0].metalFirst,exact=direct||(idleAxes>>vi&1);
if(at){
const point=exact?find(at,undefined,0):at.map(b=>b.lo);
if(exact?point:checked(point))return{value:edge,witness:point};
}
if(direct){if(upper)hi--;else lo++;}
}
const start=lo,end=hi,half=at=>copyBox(root,vi,upper?at:start,upper?end:at);
while(lo<hi){
const mid=upper?Math.ceil((lo+hi)/2):(lo+hi)>>1;
const found=find(half(mid),undefined,3<<(2*vi));
if(found){
witness=found;
if(upper)lo=found[vi];else hi=found[vi];
}
else if(upper)hi=mid-1;else lo=mid+1;
}
if(!witness||witness[vi]!==lo)witness=find(copyBox(root,vi,lo,lo),undefined,3<<(2*vi));
return witness?{value:lo,witness}:null;
};
const lower=extreme(false);
if(!lower)return false;
const upper=lower.value===root[vi].hi?lower:extreme(true);
if(!upper)return false;
const b=bounds[vi]||(bounds[vi]={...vars[vi],lo:lower.value,hi:upper.value}),w=witnesses[vi]||(witnesses[vi]={lo:lower.witness,hi:upper.witness,low:region});
if(lower.value<b.lo){b.lo=lower.value;w.lo=lower.witness;w.low=region;}
if(upper.value>b.hi){b.hi=upper.value;w.hi=upper.witness;}
spans[vi]=unite([...spans[vi],{lo:lower.value,hi:upper.value}]);
if(spans[vi].length>1)b.ranges=spans[vi];else delete b.ranges;
return true;
};
for(let vi=0;vi<vars.length;vi++)if(!extend(vi,regs[0]))return null;
if(!boundsExhausted&&bounds.some(b=>b.lo>b.floor||b.hi<(b.ceiling||999))){
const onePath=solverFast&&solverSingleRegion(proof,instances,combo,skills);
const free=!proof.regions&&!onePath&&solverConditionVariables(combo,proof.assign,targets);
const regions=proof.regions||(free?findVariableConditionProof(combo,targets,hexId,bat,proof.assign,tensionMul,fourceEls,accept,null,free,proof.rating==='gold',null,{proof,instances,decays}):[]),own=onePath&&!proof.regions?'':solverConditionRegionKey(instances,decays,trace);
if(free&&regions.size>1&&vars.activeSlots!==free.activeSlots)return solveSolverConditionBounds(combo,targets,hexId,bat,{...proof,regions},tensionMul,fourceEls,accept,defer);
const saved=quota&&bounds.map(b=>({...b})),ends=quota&&witnesses.map(w=>({...w}));
if(quota)quota.restart();
for(const[key,r]of regions){
if(key===own)continue;
const region=enlist(r);
use(region);
region.root=whole();
if(!region.root)continue;
regs.push(region);
for(let vi=0;vi<vars.length;vi++)extend(vi,region);
}
if(regions.size)regions.clear();
if(boundsExhausted){
if(solverFast)solverSearchCapped(true);
boundsExhausted=false;regs.length=1;
saved.forEach((b,vi)=>{bounds[vi]=b;witnesses[vi]=ends[vi];});
}
if(quota)quota.restart();
}
if(compiled)compiled.clear();
if(knownConstraints)knownConstraints.clear();
const low=lead>=0?witnesses[lead].low:null;
let chosen=null;
if(low&&low.fan>1){use(low);chosen=find(copyBox(low.root,lead,bounds[lead].lo,bounds[lead].lo));}
if(!chosen){use(regs[0]);chosen=find(regs[0].root);}
if(!chosen)return null;
const verified=checked(chosen);
if(verified&&verified.tape)solverConditionTrace(verified,record);
if(replayData)replayData.release();
record.open=false;record.tape=record.signature=record.actions=null;
if(tables){tables.clear();tables.layout=null;}
const slices=()=>{
const conditionalBounds=new Map();
if(regs.length===1)use(regs[0]);
const holds=regs.length===1?checked:(values,verify)=>regs.some(r=>(r===regs[0]||values.every((x,i)=>x>=r.root[i].lo&&x<=r.root[i].hi))&&(use(r),checked(values,verify)));
const addSlice=(anchor,side)=>{
const values=witnesses[anchor][side].slice();
const target=vars.length===1?0:(anchor+1)%vars.length;
let id=String(target);
for(let i=0;i<values.length;i++)if(i!==target)id+=','+values[i];
if(conditionalBounds.has(id))return;
const fixed=vars.map((v,i)=>({variable:i,value:values[i]})).filter(v=>v.variable!==target);
const b=bounds[target],covered=new Uint8Array(b.hi-b.lo+1);
for(const r of regs){
let lo=b.lo,hi=b.hi;
if(r!==regs[0]){
if(fixed.some(f=>f.value<r.root[f.variable].lo||f.value>r.root[f.variable].hi))continue;
lo=Math.max(lo,r.root[target].lo);hi=Math.min(hi,r.root[target].hi);
}
if(below&&r.list.length&&fixed.every(f=>f.value>=below[f.variable]))hi=Math.min(hi,below[target]-1);
let moving=r.list;
({lo,hi,moving}=solverSliceRange(moving,target,values,b,lo,hi,limits,directionAt));
if(hi<lo)continue;
if(!moving.length){covered.fill(1,lo-b.lo,hi-b.lo+1);continue;}
for(let value=lo;value<=hi;value++){
if(covered[value-b.lo])continue;
values[target]=value;
let i=0;while(i<moving.length&&limits(moving[i],null,values))i++;
if(i===moving.length)covered[value-b.lo]=1;
}
}
const verified=value=>{values[target]=value;return holds(values,true);};
let ranges=unite(covered,b.lo);
if(ranges.some(r=>!verified(r.lo)||r.hi!==r.lo&&!verified(r.hi))){
for(let i=0;i<covered.length;i++)if(covered[i]&&!verified(b.lo+i))covered[i]=0;
ranges=unite(covered,b.lo);
}
conditionalBounds.set(id,{fixed,target,ranges});
};
if(quota)quota.slicing();
for(let vi=0;vi<vars.length;vi++)for(const side of['lo','hi'])addSlice(vi,side);
return Array.from(conditionalBounds.values());
};
if(solverFast&&defer&&vars.length&&verified&&!boundsExhausted&&(!quota||quota.canDefer(bounds))){defer.slices=slices;return{...verified,statBounds:bounds};}
const conditionalBounds=slices();
if(boundsExhausted)return null;
return{...verified,statBounds:bounds,conditionalBounds};
}
function findSolverConditionProof(combo,targets,hexId,bat,acceptActions,goldOnly,state,neutralMemo){
if(solverGoldFound())goldOnly=true;
const below=!!(_solverGoldState&&_solverGoldState.below);
if(solverFast){
const previous=solverPreviousProof(state,goldOnly,below);
if(previous!==undefined)return previous;
}
if((!solverFast||!state.done)&&(!targets||!targets.length||!priOrderOK(combo)||combo.length>SOLVER_MAX_ACTIONS)){state.tailRank=0;return null;}
const gate={};
if(solverConditionBlocked(combo,targets,hexId,bat,gate,state,goldOnly,below))return null;
const single=gate.total===1,fEls=gate.fEls;
const eggs=combo.filter(solverEggSource).length;
const tension=single&&eggs?getTensionTier(eggs).mul:1;
const pending=goldOnly&&!solverGoldFound()?state:null;
const best=solverProofLayouts(combo,targets,hexId,single,eggs,below,goldOnly,acceptActions,state,neutralMemo,(party,assign,diagnostic,memo,vars,seed)=>{
if(!party)return findVariableConditionProof(combo,targets,hexId,bat,assign,tension,fEls,acceptActions,diagnostic.runs,vars,goldOnly,pending,undefined,seed||undefined);
diagnostic.accept=acceptActions;
diagnostic.trace=[];
diagnostic.neutral=memo;
const proof=verifySolverConditionParty(combo,targets,hexId,bat,party,assign,tension,fEls,undefined,true,diagnostic);
if(!proof&&pending&&diagnostic.maybeOrange)pending.maybeOrange=true;
return proof;
});
if(solverFast){state.done=true;state.below=below;state.seeds=null;}
if(best){
state.raw=best;state.tension=tension;state.fEls=fEls;state.accept=acceptActions;
}
return!best||goldOnly&&best.rating!=='gold'?null:best;
}
function finalizeSolverConditionProof(entry,targets,hexId,bat,forOrder=false){
const state=entry.conditionState;
if(!state)return;
if(solverFast&&state.work)return solverRequestConditionProof(entry,state,forOrder);
if(!solverFast||!Object.prototype.hasOwnProperty.call(state,'proof')){
const{raw,tension,fEls,accept}=state,proof={...raw,party:cloneSolverConditionParty(raw.party)};
state.proof=solveSolverConditionBounds(entry.combo,targets,hexId,bat,proof,tension,fEls,accept,forOrder?state:null)||proof;
}
if(solverFast&&state.slices&&!forOrder){
state.proof={...state.proof,conditionalBounds:state.slices()};
delete state.slices;
}
entry.conditionProof=state.proof;
if(!solverFast||!state.slices)delete entry.conditionState;
}
function solverFinisherDamage(u,hexId,hp){
const sk=lookupSkill(u.id),hits=SolverActionGate.hits(u),eff=actionPlus1(sk,u.equip),equip=u.equip||solverDefaultEquip(sk);
const fixed=sk.fixedDmg||weaponMetaValue(equip,'fixedDmg'),bound=solverMinimumDamageBound(u,hexId,null,null,false,true);
let cost=bound.chip,gap=bound.spread,peak=Infinity;
if(sk.dmg||fixed){
if(!sk.dmg||sk.dmg.rises){
const d=calcSkillDamage(sk,EXT_STATS,hexId,null,eff,u.equip);
if(d)peak=d.min*hits;
}
}else if(!eff&&actionAtUnstable(u,0,0)){
const st={atk:0},from=Math.max(solverStatMin('atk',equip),Math.floor(MONSTER_DB[hexId].s[2]/SOLVER_DEF_RATIOS[1])+1);
cost=hp;
for(let x=from;x<=999;x++){
st.atk=x;
const d=calcSkillDamage(sk,st,hexId,null,eff,u.equip);
if(d&&d.min>0){cost=d.max*hits;break;}
}
}
return{cost,gap,peak,hits,head:cost*(hits-1)/hits,last:u.earlyKill||solverRandomLast(u)||weaponMetaValue(u.equip,'wmul')};
}
function solverFinisherMask(context,c,loose,read){
const hexId=context.hexId,cap=monHpMin(context.mon.s[0])-1;
let spent=0,spread=0,forced=0,eggs=false;
for(let i=0;i<c.length;i++){
const v=c[i];
if(!(v.at>0)){if(solverEggSource(v))eggs=true;else return;continue;}
if(isSolverNonDamageRemoval(v))return;
const row=read(v);
if(!row)return;
spent+=row.cost;spread+=row.gap;
if(row.last){if(forced)return 0;forced=1<<i;}
}
let mask=0;
const gold=solverGoldFound()&&!eggs&&(!loose||c.length===SOLVER_MAX_ACTIONS||c.some(_actionPri));
for(let i=0;i<c.length;i++){
const v=c[i];
if(!(v.at>0)||forced&&forced!==(1<<i))continue;
const row=read(v),room=cap-spent+row.cost;
if(room<row.head||eggs&&!solverEggDamageAction(v))continue;
if(gold){
const need=context.mon.s[0]-cap+spread-row.gap;
if(row.peak<need||row.hits>1&&Math.floor(room/(row.hits-1))-row.gap<need)continue;
}
if(loose)return 1;
if(solverKillerFormOK(v,hexId,null))mask|=1<<i;
}
return mask;
}
function solverProveOrders(context,e,prove,won,orders,endings,remaining){
raceMulKills={c:e.combo,k:new Set()};
if(endings===undefined||endings>>(e.combo.length-1)&1)prove(e.combo,undefined,true);
const kills=raceMulKills.k;raceMulKills=null;
if(!won()){
const field=remaining();
if(field!==false){
if(context.isMetal?context.T>1:context.mon)findBestOrderedAssignment(e.combo,{hexId:context.hexId,targets:context._offTargets,endings,field},1,null,null,c=>(orders&&orders.push(c),prove(c)));
if(orders&&!won())solverRecoverMercy(context,e.combo,visit=>orders.some(visit),prove);
}
}
return kills;
}
function solverLocalOrders(context,e,key,below,endings,screen,orange=false){
const{bat,hexId,_offTargets,singleNonMetal}=context;
const trials=solverFast&&[],orders=solverMercyIndex(e.combo,context.walk)>=0?[]:null;
const found={combo:e.combo,proof:null,state:{}};
if(singleNonMetal&&!solverFast&&e.combo.length>SOLVER_ROUND_SIZE){
const hp=monHpMin(context.mon.s[0]);
endings=solverFinisherMask(context,e.combo,false,v=>solverFinisherDamage(v,hexId,hp));
if(endings===0)return found;
}
const won=()=>!!found.proof&&(orange||found.proof.rating==='gold');
const verify=(c,acceptActions,state,neutralMemo)=>{
const p=findSolverConditionProof(c,_offTargets,hexId,bat,acceptActions,!orange,state,neutralMemo);
if(solverFast&&!p&&state.tailRank!==0&&(!solverGoldFound()||below&&!singleNonMetal)&&(!state.fixed||state.maybeOrange))trials.push({combo:c,state,acceptActions});
if(p&&(!found.proof||getRankOrderValue(p.rating)>getRankOrderValue(found.proof.rating))){found.combo=c;found.proof=p;found.state=state;}
return p;
};
const valid=(c,acceptActions,initial)=>{
if(!initial&&!acceptActions&&c.every((v,i)=>v===e.combo[i])||!solverMultiPlayerEnabled()&&isMultiTargetOnly(c,null))return false;
if(!acceptActions&&!initial&&(!solverEarlyStopStructureOK(c)||solverRaceMulIndex(c,true)===null))return false;
return true;
};
const route=screen&&screen(orders,trials,found,won,verify,valid);
const prove=route?route.prove:(c,acceptActions,initial=false)=>{
if(!valid(c,acceptActions,initial))return false;
verify(c,acceptActions,initial?found.state:{},null);return won();
};
const kills=solverProveOrders(context,e,prove,won,orders,endings,route?route.remaining:()=>null);
found.kills=kills;
if(solverFast)solverSaveOrders(context,key,below,e,route,won,found,trials);
return found;
}
function solverOffProve(context,e,orange,peek){
const below=!!(_solverGoldState&&_solverGoldState.below);
return solverFast?solverContinueProof(context,e,orange,peek,below):solverLocalOrders(context,e,null,below,undefined,null,orange);
}
function solverPriorityFloor(combo,hp,chip){
let sum=0,top=0;
for(const v of combo){const p=chip(v);sum+=p;if(p>top)top=p;}
return sum-top<hp;
}
function solverProofOrder(args,context){
const{singleNonMetal}=context,{filtered}=args;
if(!args.order){
args.ranks=new Map();args.selected=new Map();args.pending=[];args.next=0;args.order=[];args.seen=0;
if(solverFast&&singleNonMetal)solverProofSetup(args,context);
}
if((args.seen<filtered.length||context.held&&context.held.length)&&context.done!==false){
const fresh=context.held||[],start=args.seen;
for(let i=start;i<filtered.length;i++){filtered[i].genericSwap=solverGenericSwapKey(context,filtered[i].combo);fresh.push(i);}
args.seen=filtered.length;context.held=null;
fresh.sort(solverOrder.proof(filtered));
if(singleNonMetal){
const hp=monHpMin(context.mon.s[0]);
if(solverFast)solverProofRanks(args,context,fresh,start,hp);
else{
const chip=v=>solverMinimumDamageBound(v,context.hexId,null,undefined,true).chip;
for(const i of fresh)filtered[i].floorDead=!solverPriorityFloor(filtered[i].combo,hp,chip);
}
}
for(const i of fresh)args.order.push(i);
}
}
function solverLowPriorityQueue(args,context){
const{filtered}=args;
args.below=true;args.next=args.ahead=0;
if(context.clustersB){for(const i of args.pending)filtered[i].ruleCluster.held.push(i);args.order=[];args.fill=false;args.cut=false;args.cutAt=undefined;context.below=true;context.cluster=0;context.done=false;context.queues=null;context.nextLB=context.clustersB.length?context.clustersB[0].lb:null;}
else args.order=args.pending;
args.pending=[];
}
function solverProofBatch(args,context,orange){
const{stop}=context,{filtered}=args;
const{ranks,selected}=args,bounds=solverFast&&args.top&&solverProofWindow(args,context,orange);
for(;;){
const order=orange?args.pending:args.order;
for(let next=args.next;next<order.length;){
if(solverFast&&solverPaused())return true;
const i=order[next],e=filtered[i],cp=solverGenericSwapRank(e.genericSwap,ranks);
if(bounds&&bounds.skip(e,next,order)){next=args.next;continue;}
if(cp!==2&&!orange&&!args.below&&e.floorDead){next++;args.next=next;solverGenericSwapRank(e.genericSwap,ranks,0,cp);args.pending.push(i);continue;}
if(solverFast&&cp!==2&&context.remote&&solverOffProve(context,e,orange,true)===undefined)return solverProofWaiting(context,args,orange,e,order,next);
args.next=++next;
if(cp===2){if(!orange)solverGenericSwapRank(e.genericSwap,ranks,2,cp);continue;}
const found=solverOffProve(context,e,orange),proof=found.proof,rank=proof?getRankOrderValue(proof.rating):0;
solverGenericSwapRank(e.genericSwap,ranks,rank,cp);
if(proof&&rank>cp){
e.lazyBounds=context.singleNonMetal&&!e.combo.some(v=>isSolverNonDamageRemoval(v));
selected.set(e,found);
if(bounds)bounds.note(e,found,proof,rank);
}
if(orange){if(rank===2)break;}
else if(!proof)args.pending.push(i);
else if(rank>cp){
if(stop&&stop.on&&solverVerdictGold(stop,proof)){stop.gold=true;return true;}
}
}
if(bounds){const more=bounds.finish();if(more===null)continue;return more;}
break;
}
}
function buildSolverNeutralConditions(entry,targets,bat){
const proof=entry.conditionProof;
return{
bat,turn2Cost:entry.combo.length>SOLVER_ROUND_SIZE?proof.roundCost:null,multiOnly:isMultiTargetOnly(entry.combo,entry.assign||null),
proof:{rating:proof.rating,party:proof.party,assign:proof.assign,eggAssign:proof.eggAssign||null,eggTargets:proof.eggTargets||{},actualAT:proof.actualAT,roundCost:proof.roundCost,
...(proof.fallbackKind?{fallbackKind:proof.fallbackKind}:{}),
pathSig:proof.pathSig||'',actionResults:proof.actionResults||null,
statBounds:proof.statBounds||null,conditionalBounds:proof.conditionalBounds||null},targets
};
}
function solverRenderFailed(e){console.error('[Solver]',e);window._solverRenderError=e;window._solverSolvable=null;return'<div style="color:#f44;font-size:9px;">⚠ Solver error</div>';}
const SOLVER_ROW_FALLBACK_TAG={
'':' <span style="color:#fa0;font-size:9px;" title="mercy/KMC → kill all">⚡</span>',
'partial-mercy':' <span style="color:#fa0;font-size:9px;" title="Fallback: defeat some companions, then Mercy">⚡</span>'
};
const SOLVER_MISS_LABEL={all:'💨',partial:T('💨 (partial)','💨（部分）','💨（一部）')};
const SOLVER_HIT_LABEL={hit:T('Enemies hit: ','命中 ','命中 '),target:T('Targets: ','目標 ','対象 '),unit:T('',' 隻','体')};
const SOLVER_VARIANT_MAX=12;
const SOLVER_DASH='<div style="color:#666;font-size:10px;margin-left:16px;">—</div>';
const solverBlockPromptHTML=bucket=>'<div id="'+bucket+'_blk" style="font-size:10px;margin-left:16px;color:#08c;cursor:pointer;" onclick="showBlockFallback(\''+bucket+'\')">'+L17+'</div>';
const SOLVER_METAL_GATE_LABEL=T('Metal+Non-Metal: players usually flee instead of fighting. Click to calculate anyway.','金屬+非金屬：實務上多半逃跑不打，想打再點擊計算。','メタル+非メタル：普通で逃げる。戦うならクリックで計算開始。');
const solverMetalGatePromptHTML=(elementId,index)=>'<div id="'+elementId+'_mg" style="font-size:10px;margin-left:16px;color:#08c;cursor:pointer;" onclick="_solverRunMetalGate('+index+')">'+SOLVER_METAL_GATE_LABEL+'</div>';
const SOLVER_HTML_ESCAPES={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
function solverConditionText(value){return String(value).replace(/[&<>"']/g,c=>SOLVER_HTML_ESCAPES[c]);}
function solverDisplayName(v,proof,ci,format){
const name=DISPLAY_LANG==='EN'?(v.en||v.jp||weaponMetaValue(v,'en')||v):(v.jp||v);
if(!format)return name;
const result=proof&&(proof.actionResults||[]).find(row=>row.ci===ci),note=(v.note||'').replace(/💨/g,'')+(result&&SOLVER_MISS_LABEL[result.miss]||'');
if(format==='variant')return solverConditionText(name+note+(v.tgtGroup!==undefined?'→'+(v.tgtGroup+1):''));
return'<span style="color:#ccc;">'+name+'</span>'+(note?'<span style="font-size:9px;">'+note+'</span>':'');
}
function getMonsterShieldName(hx){return getMonsterDisplayName(hx)+(MONSTER_DB[hx].s[4]>0?'🛡️':'');}
function mergedSpeciesLabel(group,name){return(name!==undefined?name:getMonsterShieldName(group.hex))+((group.count||1)>1?'×'+group.count:'');}
function mergeSameSpeciesGroups(groups,keyOf){
const key=keyOf||(g=>g.hex),merged=[],offset=[],byKey=new Map();
(groups||[]).forEach((g,gi)=>{
const count=g.count||1,k=key(g),same=byKey.get(k);
if(same){offset.push(same.count);same.count+=count;same.groupIdxs.push(gi);return;}
offset.push(0);
const entry={...g,count,groupIdxs:[gi]};
byKey.set(k,entry);
merged.push(entry);
});
return{merged,offset,of:hex=>merged.find(m=>m.hex===hex)||{count:1,groupIdxs:[]}};
}
function solverTraceInstanceNames(targets,same=mergeSameSpeciesGroups(targets)){
return targets.flatMap((t,i)=>{
const idxs=same.of(t.hex).groupIdxs,count=t.count||1;
const label=(t.name||getMonsterShieldName(t.hex))+(idxs.length>1?' '+String.fromCharCode(65+idxs.indexOf(i)):'');
return Array.from({length:count},(_,n)=>count>1?label+(n+1):label);
});
}
function getStatLabel(st){const domain=_solverStatDomains.get(st);if(domain&&domain.sum)return domain.sum.map(getStatLabel).join('＋');if(domain&&domain.label)return domain.label;return String(st).startsWith('atk@')?'ATK('+solverDisplayName(st.slice(4))+')':'ATK';}
function solverActorMark(index){return'①②③④'[index]||(index+1)+'.';}
function solverPercent(value){return value%1===0?value+'%':value.toFixed(1)+'%';}
function solverBoundText(lo,hi,key,floor){
const domain=key&&_solverStatDomains.get(key),ceiling=(domain&&domain.max)||999;
return lo===floor&&hi===ceiling?' '+L78:lo===hi?'='+lo:hi===ceiling?'≥'+lo:' '+lo+'–'+hi;
}
function solverConditionValue(proof,index,key,summary=false){
const bounds=proof.statBounds,bound=bounds&&bounds.find(b=>b.index===index&&b.key===key);
const domain=_solverStatDomains.get(key),sum=domain&&domain.sum,stats=proof.party[index].stats,label=getStatLabel(key);
if(summary||sum){
if(!summary&&bound&&bound.lo===domain.min&&bound.hi===domain.max)return'';
return label+(bound?(bound.ranges||[bound]).map(r=>solverBoundText(r.lo,r.hi,key,bound.legal)).join(T(' or ',' 或 ',' または ')):'='+(sum?getDamageStat(key,stats):stats[key]));
}
if(bound&&bound.ranges)return label+' '+bound.ranges.map(r=>r.lo===r.hi?r.lo:r.lo+'–'+r.hi).join(T(' or ',' 或 ',' または '));
const lo=bounds?bound?bound.lo:solverStatMin(key):stats[key],hi=bounds?bound?bound.hi:999:stats[key];
return label+' '+(lo===hi?lo:lo+'–'+hi);
}
function renderSolverConditionalBounds(proof,compact=false){
if(!proof||!proof.statBounds||!proof.conditionalBounds)return'';
const usage=new Map((proof.usage||[]).map(row=>[row.index,row.stats]));
const used=bound=>(usage.get(bound.index)||[]).includes(bound.key),label=bound=>solverActorMark(bound.index)+' '+getStatLabel(bound.key);
const rows=proof.conditionalBounds.filter(c=>c.ranges.length&&c.fixed.every(f=>f.variable<c.target)).map(c=>{
const bound=proof.statBounds[c.target];
if(!used(bound))return'';
const premise=c.fixed.filter(f=>used(proof.statBounds[f.variable])).map(f=>label(proof.statBounds[f.variable])+'='+f.value).join(' ＋ ');
const range=label(bound)+c.ranges.map((v,i)=>{const text=solverBoundText(v.lo,v.hi,bound.key,bound.legal);return i?text.trimStart():text;}).join(T(' or ',' 或 ',' または '));
return premise?(compact?premise+' → ':T('When ','當 ','')+premise+T(', then ',' 時，',' のとき、'))+range:range;
}).filter(Boolean);
if(!rows.length)return'';
return'<span style="white-space:nowrap;">'+rows.map(row=>solverConditionText(row)).join('；')+'</span>';
}
function solverActionStatText(proof,index,row){
if(!row)return'';
const stats=proof.party[index].stats;
return row.stats.map(key=>{
const domain=_solverStatDomains.get(key);
return getStatLabel(key)+' '+(key==='atk'&&proof.useStats?row.atk:domain&&domain.sum?getDamageStat(key,stats):stats[key]);
}).join(' · ');
}
function solverTraceConditionHeader(conditions,proof,combo,targetBatch,usages){
const escape=solverConditionText,seat=index=>L20+(index+1);
const lines=['<div style="color:#0ff;">'+L60+'</div>','<div style="color:#888;">'+L19+'</div>'];
if(conditions.targets.length)lines.push('<div>'+L21+targetBatch.merged.map(g=>mergedSpeciesLabel(g,escape(g.name))+(g.hp===null?'':' HP '+g.hpLow+'–'+g.hp)).join(' / ')+'</div>');
lines.push('<div style="color:#0ff;">'+L71+' · '+L73+': '+escape(proof.rating)+'</div>');
lines.push('<div style="color:#789;">'+(proof.statBounds
?T('Each stat range below shows its individual limits; values from different ranges cannot be freely combined. Verified pairings are examples with the stated values fixed, not the complete conditions for intermediate values.',
'下列範圍是各能力分別可達的上下界，不能任意配對。搭配例須固定所列數値；它們不是中間數値的完整成立條件。',
'以下は各能力それぞれの上下限で、自由に組み合わせることはできません。組合せ例は記載値を固定した場合の例であり、中間値の全条件ではありません。')
:L72)+'</div>');
for(const index of[0,1,2,3]){
const usage=usages.get(index),stats=usage?usage.stats.map(key=>solverConditionValue(proof,index,key)).filter(Boolean):[];
lines.push('<div>'+seat(index)+' · Lv'+proof.party[index].lv+' · '+L75+' '+(index+1)+(stats.length?' · '+stats.join(' · '):'')+'</div>');
}
const conditional=renderSolverConditionalBounds(proof);
if(conditional)lines.push('<div style="color:#0cc;">'+((proof.conditionalBounds||[]).some(c=>c.fixed.length)?T('Verified pairings (examples): ','已驗證的搭配例：','検証済みの組合せ例：'):'')+conditional+'</div>');
if(proof.statBounds&&proof.statBounds.length>1)lines.push('<div style="color:#789;">'+T('Verified example: ','成立數値例：','成立例：')
+proof.statBounds.filter(b=>(proof.usage||[]).some(row=>row.index===b.index&&row.stats.includes(b.key)))
.map(b=>escape(seat(b.index)+' '+getStatLabel(b.key)+' '+(b.keys?getDamageStat(b.key,proof.party[b.index].stats):proof.party[b.index].stats[b.key]))).join(' · ')+'</div>');
lines.push('<div>AT '+combo.reduce((n,v)=>n+(v.at||0),0)+(conditions.turn2Cost===null?'':' + '+conditions.turn2Cost+' ('+L06+')')+'=Bat. '+conditions.bat+'</div>');
if(conditions.multiOnly)lines.push('<div style="color:#ff0;">'+L68+'</div>');
lines.push('<div style="color:#789;">'+L69+'</div>');
return lines.join('');
}
function renderSolverConditionSummary(row){
const proof=row.neutralConditions&&row.neutralConditions.proof;
if(!proof)return'';
const usage=solverRowUsage(row,proof);
const conditional=renderSolverConditionalBounds(proof,true);
if(conditional)return(proof.statBounds.some(b=>b.keys)&&proof.statBounds.some(b=>b.lo!==b.hi)&&(proof.conditionalBounds||[]).some(c=>c.fixed.length)?T('Example pairing: ','搭配例：','組合せ例：'):'')+conditional;
return usage.map(row=>{
const values=row.stats.map(key=>solverConditionValue(proof,row.index,key,true)).filter(Boolean);
return values.length?solverActorMark(row.index)+' '+solverConditionText(values.join(' + ')):'';
}).filter(Boolean).join(' · ');
}
function renderSolverPlanVariantRows(data,more){
if(more){
for(const t of more.parentElement.querySelectorAll('template[data-solver-more="'+more.dataset.solverMore+'"]'))t.parentNode.replaceChild(t.content,t);
more.remove();return;
}
const rows=data.planVariants||[],skillRows=data.skillVariants||[];
if(!rows.length&&!skillRows.length)return'';
const line=(v,kind,index)=>{
const proof=v.neutralConditions?v.neutralConditions.proof:v.battleProof;
const note=v.neutralConditions?renderSolverConditionSummary(v):proof?solverConditionText(proof.rating):'';
const text=v.combo.map((action,ci)=>solverDisplayName(action,proof,ci,'variant')).join(' + ')+(v.fallback?SOLVER_ROW_FALLBACK_TAG[v.fallbackKind||'']:'')
+(v.sameCount>1?' <span style="color:#888;">×'+v.sameCount+'</span>':'')
+(note?' <span style="color:#39C5BB;">'+note+'</span>':'');
if(!(v.neutralConditions&&v.neutralConditions.proof)&&!v.battleProof)return'<div style="color:#aaa;">· '+text+'</div>';
return'<details data-solver-variant-kind="'+kind+'" data-solver-variant-index="'+index
+'" ontoggle="expandCombo(this)" style="color:#aaa;">'
+'<summary style="cursor:pointer;">'+text+' <span style="color:#8cf;">'+L07+'</span></summary>'
+'<div></div></details>';
};
const out=[],limit=SOLVER_VARIANT_MAX;
for(const kind of['planVariants','skillVariants']){
const skills=kind==='skillVariants',list=skills?skillRows:rows;
if(!list.length)continue;
out.push(skills?'<div style="color:#0ff;margin-top:2px;">'+T('Same-AT skills — different skill, same AT; each with its own variants and conditions','同 AT 招 —— 招式不同、AT 相同，各自的變體與條件','同じ AT の技 —— 技は違うが AT は同じ、各自の変種と条件')+'</div>':'<div style="color:#0ff;margin-top:2px;">'+T('Merged variants — same skills, different gear / target / buff placement','已合併的變體 —— 同一組招式，武器／攻擊目標／增益位置不同','統合した変種 —— 同じ技構成、武器・指定・補助の位置違い')+'</div>');
const groups=new Map(),template=html=>'<template data-solver-more="'+kind+'">'+html+'</template>';
for(let i=0;i<list.length;i++)solverMapEntry(groups,skills?list[i].skillKey:'',()=>[]).push(i);
for(const indices of groups.values()){
const shown=[],extra=[],first=list[indices[0]];
for(const i of indices)(i<limit?shown:extra).push(line(list[i],kind,i));
const title=skills?'<div style="color:#8cf;">'+first.combo.filter(a=>a.at>0).map(a=>solverConditionText(solverDisplayName(a))).join(' + ')+'</div>':'';
if(shown.length)out.push(title+shown.join('')+(extra.length?template(extra.join('')):''));
else out.push(template(title+extra.join('')));
}
if(limit<list.length)out.push('<div data-solver-more="'+kind+'" style="color:#39C5BB;cursor:pointer;" onclick="renderSolverPlanVariantRows(null,this)">· +'+(list.length-limit)+T(' more variants (click to show)',' 個變體（點擊展開）',' 件の変種（クリックで表示）')+'</div>');
}
return out.join('');
}
function renderSolverSimTrace(data){
const{neutralConditions:conditions,combo=[],killTargets,defend,fieldMetal}=data;
if(!conditions&&!(killTargets&&killTargets.length))return'<div style="color:#666;font-size:9px;margin-left:24px;">—</div>';
let proof=conditions?conditions.proof:data.battleProof;
if(!proof)return'<div style="color:#888;font-size:9px;margin-left:24px;">'+L19+'</div>';
proof={...proof,useStats:!conditions,usage:solverRowUsage(data,proof)};
const chars=proof.party,assign=proof.assign,escape=solverConditionText;
const eggAssign=conditions?data.eggAssign:proof.eggAssign||data.eggAssign,eggTargets=proof.eggTargets||{};
const rows=new Map((proof.actionResults||[]).map(r=>[r.ci,r])),usages=new Map((proof.usage||[]).map(r=>[r.index,r]));
const targetBatch=conditions?mergeSameSpeciesGroups(conditions.targets):null;
const names=solverTraceInstanceNames(conditions?conditions.targets:killTargets,targetBatch||undefined);
const allies=T('All allies','全員','味方全員'),seat=index=>L20+(index+1);
const charLabel=c=>c?L20+(c.slot||chars.indexOf(c)+1)+(c.job!=null&&VOC_STATS[c.job]?' '+(DISPLAY_LANG==='EN'?VOC_STATS[c.job].en:VOC_STATS[c.job].jp):''):'?';
const hpRange=i=>'HP '+Math.max(0,i.hpLow)+'–'+Math.max(0,i.hp);
const remainingText=(left,empty=L28)=>left.length?left.map((i,n)=>'<b>'+names[i.index===undefined?n:i.index]+'</b> '+hpRange(i)).join(' / '):empty;
const damageDetail=row=>row&&row.kind==='damage'?row.targets.map(t=>{
const ko=t.outcome==='ko',possible=t.outcome==='possible';
return names[t.index]+(t.miss?' '+SOLVER_MISS_LABEL.all:'')+': '+hpRange({hp:t.hpBefore,hpLow:t.hpLowBefore})+'→<span style="color:'+(ko?'#f44':possible?'#f80':'#8f8')+';">'
+Math.max(0,t.hpLow)+'–'+Math.max(0,t.hp)+'</span>'+(ko?L32:possible?L33:'');
}).join(' / '):'';
const hitText=(v,kind,row)=>{
const area=kind==='G'||kind==='A';
let text=' · '+(area?T('Hits per enemy','每隻擊數','1体あたりの攻撃回数'):L65)+' '+SolverActionGate.hits(v);
if(area&&row){
text+=' · '+SOLVER_HIT_LABEL.hit+row.hitCount+SOLVER_HIT_LABEL.unit;
if(row.hitCount!==row.targets.length)text+=' / '+SOLVER_HIT_LABEL.target+row.targets.length+SOLVER_HIT_LABEL.unit;
}
return text;
};
const mercyTargets=row=>{
const hit=new Map(),groups=new Map(),parts=[];
for(const t of row.targets){
hit.set(t.hex,(hit.get(t.hex)||0)+1);
solverMapEntry(groups,t.groupIdx,()=>({hex:t.hex,indices:[]})).indices.push(t.index);
}
for(const[i,{hex,indices}]of groups){
const group=conditions.targets[i];
let base=escape(group&&group.hex===hex?group.name:getMonsterShieldName(hex));
if(group&&hit.get(hex)<targetBatch.of(hex).count){
const rebase=(targetBatch.offset[i]||0)-conditions.targets.slice(0,i).reduce((sum,g)=>sum+g.count,0);
base+=' '+indices.map(index=>index+rebase+1).join(',');
}
parts.push({hex,count:indices.length,base});
}
return mergeSameSpeciesGroups(parts,p=>p.base).merged.map(p=>mergedSpeciesLabel(p,p.base)+' '+L24).join(' / ');
};
let html=conditions
?'<div style="font-size:9px;color:#aaa;margin-left:24px;border-left:1px solid #555;padding-left:6px;margin-top:2px;">'+solverTraceConditionHeader(conditions,proof,combo,targetBatch,usages)
:'<div style="font-size:9px;color:#aaa;margin-left:24px;border-left:1px solid #555;padding-left:4px;margin-top:1px;"><div style="color:#888;">'+L21+remainingText(solverInitialInstances(killTargets,fieldMetal),'')+'</div>';
for(let ci=0;ci<combo.length;ci++){
if(ci%SOLVER_ROUND_SIZE===0){
const acting=assign.slice(ci,ci+SOLVER_ROUND_SIZE),defenders=[0,1,2,3].filter(index=>!acting.includes(index));
html+='<div style="color:#789;">'+(ci?L06:L05)
+(defenders.length?' · '+L34+defenders.map(index=>conditions?seat(index):charLabel(chars[index])).join(', '):'')+'</div>';
}
const v=combo[ci],sk=lookupSkill(v.id),row=rows.get(ci),name=solverDisplayName(v),usage=usages.get(assign[ci]);
const actionUsage=usage&&usage.actions.find(r=>r.ci===ci),statText=solverActionStatText(proof,assign[ci],actionUsage);
const equipment=actionUsage&&WEAPON_META[actionUsage.equip]?' · '+L64+' '+escape(solverDisplayName(actionUsage.equip)):'';
const stats=statText?' · '+escape(statText):'',miss=row&&SOLVER_MISS_LABEL[row.miss];
const target=eggTargets[ci],egg=solverEggSource(v),fource=!!findInlineFource([v]);
const beneficiary=egg&&target!==undefined?seat(assign[target])+' '+(conditions?escape(solverDisplayName(combo[target])):solverDisplayName(combo[target])):'';
const kind=sk&&SolverActionGate.targetKind(sk);
if(!conditions){
const char=actorAt(chars,assign,ci),lead='<div>'+L22+(ci+1)+L23+'<span style="color:#6cf;font-size:8px;">'+charLabel(char)+'</span> ',atStr=' · AT '+(v.at||0)+equipment+stats;
if(egg)html+=lead+'<span style="color:#ff0;">'+name+'</span> → '+(beneficiary||'?')+atStr+'</div>';
else if(fource)html+=lead+'<span style="color:#f80;">'+name+'</span> → '+allies+' '+L30+atStr+'</div>';
else if(!row)html+=lead+name+atStr+'</div>';
else if(v.id===SKILL_ID.みのがす){
const removed=row.targets.map(t=>names[t.index]);
html+=lead+'<span style="color:#0ff;">'+name+'</span>'+atStr+' → '+(removed.length?removed.join(',')+L24:L25)+L27+remainingText(row.remaining)+'</div>';
}else{
const mul=eggAssign&&eggAssign[ci]||1,metalOnly=mul>1&&fieldMetal&&row.targets.every(t=>isMetalHex(t.hex));
const mulStr=mul>1?'<span style="color:#ff0;">×'+mul+(metalOnly?'':'＋'+tensionFlat(mul,char&&char.lv||99))+'</span>':'';
html+=lead+'<span style="color:#ccc;">'+name+(miss?' '+miss:'')+'</span>'+mulStr+' ['+kind+']'+atStr+hitText(v,kind,row)+' → '+damageDetail(row)+L27+remainingText(row.remaining)+'</div>';
}
continue;
}
let text=L22+(ci+1)+L23+escape(name)+(miss?' '+miss:'')+' · AT '+(v.at||0)+' · '+seat(assign[ci]);
if(egg&&beneficiary)text+=' → '+beneficiary;
if(fource)text+=' → '+allies;
text+=(v.at>0?hitText(v,kind,row):'')+equipment+stats;
if(eggAssign&&eggAssign[ci])text+=' · ⊕T'+getTensionTier(tensionStage(eggAssign[ci])).lv;
if(v.earlyKill)text+=' · '+L66;
if(isSolverRandomTargetSkill(sk))text+=' · '+L67;
const detail=damageDetail(row);
if(detail)text+=' → '+detail+L27+remainingText(row.remaining);
else if(row&&row.kind==='mercy'&&row.targets.length)text+=' → '+mercyTargets(row);
else if(v.tgtGroup!==undefined&&conditions.targets[v.tgtGroup])text+=' → '+escape(conditions.targets[v.tgtGroup].name);
html+='<div>'+text+'</div>';
}
if(!conditions&&defend&&defend.length)html+='<div style="color:#789;margin-top:1px;">'+L34+defend.map(i=>charLabel(chars[i])).join(', ')+'</div>';
return html+renderSolverPlanVariantRows(data)+'</div>';
}
function renderSolverRows({bat,useStats,chars,isMetal,targets,isRound2,filtered:shownList,blockRule}){
const SHOW_INIT=5;
const bucketId='sb'+(window._solverBucketId++);
window._solverBuckets=window._solverBuckets||{};
const rowOf=solverOutputRows(chars,useStats,isMetal,targets,bat,shownList);
const renderOne=(e,hidden)=>{
const{combo,kill,eggAssign}=e;
const cid=window._solverComboId++,row=window._solverComboMap[cid]=rowOf(e);
const proof=useStats?e.battleProof:e.conditionProof;
const parts=combo.map((v,ci)=>{
let s=solverDisplayName(v,proof,ci,'summary');
if(eggAssign&&eggAssign[ci]){
const tLv=getTensionTier(tensionStage(eggAssign[ci])).lv;
s+='<span style="color:#ff0;font-size:8px;">⊕T'+tLv+'</span>';
}
return s;
});
let tag='';
if(kill==='gold')tag=' <span style="color:#ffd700;font-size:9px;">★</span>';
else if(kill==='orange')tag=' <span style="color:#f80;font-size:9px;">☆</span>';
if(e.fallback)tag+=SOLVER_ROW_FALLBACK_TAG[e.fallbackKind||''];
let comboHtml;
if(isRound2&&parts.length>SOLVER_ROUND_SIZE){
const transSkill=' <span style="color:#f80;font-weight:bold;font-size:9px;">⮕'+L06+'(+'+proof.roundCost+')</span> ';
comboHtml=parts.slice(0,SOLVER_ROUND_SIZE).join(' + ')+transSkill+parts.slice(SOLVER_ROUND_SIZE).join(' + ');
}else{
comboHtml=parts.join(' + ');
}
const disp=hidden?'display:none;':'';
if(!useStats){
const summary=renderSolverConditionSummary(row);
if(summary)tag+=' <span style="color:#39C5BB;font-size:9px;">'+summary+'</span>';
}
return'<div class="'+bucketId+'_row" style="'+disp+(!useStats?'white-space:nowrap;':'')+'font-size:10px;margin-left:16px;color:#aaa;cursor:pointer;" onclick="expandCombo('+cid+')">'
+comboHtml+tag+' <span style="color:#555;font-size:8px;">▶'+L07+'</span></div>'
+'<div id="combo_detail_'+cid+'" style="display:none;"></div>';
};
const blkGate=!blockRule&&shownList.length>0&&solverFieldBlock(targets,true)>0;
const lines=[],init=Math.min(SHOW_INIT,shownList.length);
let shownRound2=false;
for(let i=0;i<shownList.length;i++){
const e=shownList[i],initial=i<init;
lines.push(renderOne(e,blkGate||!initial));
if(initial&&e.combo.length>SOLVER_ROUND_SIZE)shownRound2=true;
}
window._solverBuckets[bucketId]={shown:blkGate?0:init,total:shownList.length,init,blocked:blkGate};
if(shownList.length>SHOW_INIT){
const remain=shownList.length-SHOW_INIT;
lines.push('<div id="'+bucketId+'_more" style="'+(blkGate?'display:none;':'')+'font-size:9px;margin-left:16px;color:#39C5BB;cursor:pointer;text-decoration:underline;" onclick="showMoreCombos(\''+bucketId+'\')">+'+remain+L09+'</div>');
}
if(blkGate)lines.unshift(solverBlockPromptHTML(bucketId));
if(shownRound2)lines.unshift('<div style="font-size:9px;margin-left:16px;color:#f80;">'+L08+'</div>');
return lines.join('');
}
function renderKathwackPlan(monId,monGroups,chars){
const{might,full,baseAcc,shown,multi,wipe,anyRes}=solverKathwackRates(monId,monGroups,chars);
let html='<div style="font-size:10px;margin-left:16px;"><span style="color:#ccc;">'+solverDisplayName(lookupSkill(18))+'</span> '
+'<span style="color:'+(baseAcc>=100?'#4f4':'#0ff')+';font-size:9px;">'+getStatLabel('might')+'='+might+' → '+solverPercent(baseAcc)+'</span>';
for(const g of shown){
const{res,eff}=g;
if(res<100||multi)html+=' <span style="color:#f80;font-size:9px;">'+(multi?mergedSpeciesLabel(g)+' ':'')+'×d='+res+' → '+solverPercent(eff)+'</span>';
}
if(multi)html+=' <span style="color:#ff0;font-size:9px;">'+L12+'≈'+solverPercent(wipe*100)+'</span>';
if(baseAcc<100)html+=' <span style="color:#888;font-size:9px;">('+(anyRes?L18:'100%')+': '+getStatLabel('might')+'≥'+full+')</span>';
return html+'</div>';
}
const SOLVER_PROOF_SLICE=500;
const SOLVER_CONDITION_BOUNDS_REPLAY_LIMIT=Infinity;
const SOLVER_CONDITION_BOUNDS_FIND_LIMIT=Infinity;
const SOLVER_CONDITION_BOUNDS_REJECT_STREAK=Infinity;
const SOLVER_CONDITION_BOUNDS_DIVE=65536;
const SOLVER_COMBO_CAP=Infinity;
const SOLVER_COMBO_RAW_CAP=Infinity;
const SOLVER_SHARD_CAP=30;
const SOLVER_SHARD_CAP_KMC_R2=14;
const SOLVER_MERCY_RECOVER_CAP=Infinity;
const SOLVER_METAL_PAD_CAP=Infinity;
const SOLVER_FINISHER_TIER_CAP=Infinity;
solverFast=typeof document==='undefined'||!document.defaultView;
function solverTrimCache(map,max,evict){while(map.size>max){const key=map.keys().next().value;if(evict)evict(map.get(key));map.delete(key);}}
function solverCachePut(map,key,value,max){map.delete(key);map.set(key,value);if(max)solverTrimCache(map,max);}
function solverEstimates(){return{aggregate:new Map(),finisher:new Map(),requirements:new Map()};}
let _solverDmgCache;
function resetSolverDamageCache(useStats,chars,hex){
const context=JSON.stringify([useStats,useStats?chars:null,hex]);
if(_solverDmgCache&&_solverDmgCache.context===context)return;
_solverDmgCache=new WeakMap();
_solverDmgCache.context=context;
_solverDmgCache.search={paper:new Map(),damage:new Map(),...solverEstimates(),variables:new Map(),terms:new Map(),kmcTailContext:null,equipOptions:new Map(),killer:new Map(),guaranteed:new Map(),mercyFields:new WeakMap(),metalTails:new WeakMap(),blockFields:new WeakMap(),shards:new WeakMap()};
}
if(solverFast)resetSolverDamageCache();
const _solverSingleRemovalBasis=solverFast&&new WeakMap();
const _solverVariantSegs=solverFast&&new WeakMap(),_solverVariantIds=solverFast&&new Map();
function solverInternVariant(key){return solverMapEntry(_solverVariantIds,key,()=>_solverVariantIds.size.toString(36));}
function solverFieldIndex(name){return _solverGoldState[name]||(_solverGoldState[name]=new WeakMap());}
function solverDamageKey(sk,st,equip){
if(sk.dmg)return sk.fixedDmg?0:solverDamageInput(sk,st);
const own=st&&st['atk@'+(equip||solverDefaultEquip(sk))];
if(own!==undefined)return own;
if(sk.fixedDmg)return 0;
return st.atk!==undefined?st.atk:(st.str||0)+'|'+(st.atkOverride===undefined?'':st.atkOverride);
}
if(solverFast)solverOrder.cluster=(ats=>c=>{let moves=0;ats.length=0;for(const v of c){if(v.at>0)ats.push(v.at);else if(!isSolverNonDamageRemoval(v))continue;moves++;}return moves+':'+ats.sort((a,b)=>a-b).join();})([]);
function solverSavedVariant(v,intern,equip){
const own=equip===undefined;
let saved=own&&_solverVariantSegs.get(v);
if(!saved){
const key=solverVariantKey(v,equip);
saved={key,id:solverInternVariant(key)};
if(own)_solverVariantSegs.set(v,saved);
}
return intern?saved.id:saved.key;
}
function solverPriorityMin(domain,read){return domain.priorityMin===undefined?domain.priorityMin=read():domain.priorityMin;}
function solverOnceIndex(variants){
const once=new Map();
for(const v of variants){const id=solverOnceId(v);if(id!==undefined)once.set(v,id);}
return once.size?once:null;
}
let solverLastSlots;
const solverElementZeroCache=solverFast&&new WeakMap();
const solverDefaultEquips=solverFast&&new WeakMap();
function solverSavedSlots(combo){
if(!solverLastSlots||solverLastSlots.combo!==combo)solverLastSlots=solverSlotRules(combo);
return solverLastSlots;
}
function solverCachedDefaultEquip(sk){
let result=solverDefaultEquips.get(sk);
if(result!==undefined)return result;
result=solverCompatibleDefault(sk);
if(sk)solverDefaultEquips.set(sk,result);
return result;
}
function solverEggRepeated(seen,idx,dmgCIs,counts){
const key=idx+':'+dmgCIs.map(ci=>counts[ci]||0).join(',');
if(seen.has(key))return true;
seen.add(key);
return false;
}
function solverSavedLayouts(combo,memo,visit,enumerate){
const once=memo.once,shape=JSON.stringify(combo.map(v=>[getSkillClassLock(v),_actionPri(v),v.priSwap?v.equip||'':null,once&&solverOnceClash(once,v,combo)>1&&v.id])),known=memo.layouts.get(shape);
if(known){if(visit)known.some((assign,k)=>visit(assign,known.patterns[k]));return known;}
const list=Object.assign([],{patterns:[]});
if(!enumerate((assign,pattern)=>{list.push(assign);list.patterns.push(pattern);return!!visit&&visit(assign,pattern);}))memo.layouts.set(shape,list);
return list;
}
const solverGenericEquips=solverFast&&new WeakMap(),solverCounterpartIds=solverFast&&new WeakMap();
function solverEggReachKey(combo,assign,chars){let ways='';for(let egg=0;egg<combo.length;egg++)if(solverEggSource(combo[egg]))for(let ci=egg+1;ci<combo.length;ci++)ways+=+solverEggCanReach(combo,egg,ci,assign,chars);return ways;}
function solverCachedDamageOrders(action,sk,hits,actor,hexes,last,fEls){
const pool=_solverGoldState.damageOrders||(_solverGoldState.damageOrders=new Map());
const forms=solverMapEntry(solverMapEntry(pool,sk),JSON.stringify([action.equip||'',hits,hexes,last,fEls]));
const input=actor?solverDamageKey(sk,actor.stats,action.equip):undefined;
const saved=forms.get(input);
if(saved)return saved;
const orders=buildSolverDamageOrders(action,sk,hits,actor,hexes,last,fEls);
forms.set(input,orders);
return orders;
}
function solverSameHitRange(prev,lo,hi){
return prev&&prev.pre&&prev.pre.min===lo&&prev.pre.max===hi;
}
function solverCachedHitRange(skill,stats,monId,fourceEls,plus1Eff,equip,n){
const contextKey=(equip||'')+'|'+monId+'|'+(fourceEls?fourceEls.join(','):'')+'|'+(plus1Eff||0)+(n>1&&atkDecay(skill)?'|'+Math.min(n,5):'');
const byStats=solverMapEntry(solverMapEntry(_solverDmgCache,skill),contextKey),statsKey=solverDamageKey(skill,stats,equip);
let result=byStats.get(statsKey);
if(result!==undefined)return result;
result=solverSkillHitRange(skill,stats,monId,fourceEls,plus1Eff,equip,n,byStats.last);
if(result)byStats.last=result;
byStats.set(statsKey,result);
return result;
}
const snapshot=solverFast&&(s=>{
s.writeToken={};
return{...s,writeToken:{},sim:s.sim.slice(),numericKills:s.numericKills&&s.numericKills.slice(),eggBenefited:s.eggBenefited&&s.eggBenefited.slice(),fourceBenefited:s.fourceBenefited&&s.fourceBenefited.slice(),tape:s.tape&&s.tape.slice(),trace:s.trace&&s.trace.slice()};
});
function solverWritableTarget(s,t){
return t.writeToken===s.writeToken?t:(s.sim[t.index]={writeToken:s.writeToken,index:t.index,hex:t.hex,groupIdx:t.groupIdx,death:t.death,hp:t.hp,hpLow:t.hpLow,killFloor:t.killFloor,alive:t.alive,hist:t.hist,top:t.top});
}
function solverAssignmentLimit(n,N,pri){
let limit=0;
for(let i=n-1,hi=N;i>=0;i--){
hi=i+1<n&&(i+1)%SOLVER_ROUND_SIZE&&pri[i]===pri[i+1]?hi-1:N;
limit=limit<<3|hi;
}
return limit;
}
function solverActionReach(action,K,largest){
const sk=lookupSkill(action.id),tgt=sk?sk.target:'S';
return tgt==='A'?K:(tgt==='G'||tgt==='RG')?largest:(tgt==='RA'||tgt==='RS')?Math.max(action.hits||0,(sk&&sk.hitRange&&sk.hitRange.max)||1):1;
}
function solverReachableRemovals(rawCombo,state,K){
let reach=0;
for(const v of rawCombo)if(v.at>0)reach+=solverActionReach(v,K,state.largest);
return!(reach<K);
}
function canMetalChipsKill(comboPads,metalHPs){
if(!metalHPs||!metalHPs.length)return true;
const chips=comboPads.map(c=>c.mdmg||0).filter(d=>d>0);
if(!chips.length)return true;
const bins=metalHPs.map(h=>monHpMin(h)-1);
return!(chips.reduce((a,b)=>a+b,0)>bins.reduce((s,b)=>s+Math.max(0,b),0))&&!(Math.max(...chips)>Math.max(...bins));
}
function solverBlockForm(action){
const pool=_solverGoldState&&solverFieldIndex('blockForms');
let form=pool&&pool.get(action);
if(form)return form;
const sk=lookupSkill(action.id),kind=SolverActionGate.targetKind(sk),attack=action.at>0,anti=attack&&solverActionAntiBlock(action,sk);
const remove=isSolverNonDamageRemoval(action),execute=remove&&solverFieldMetal&&isMetalExecutionAction(action);
const at=kind==='A',group=action.tgtGroup,locked=SolverActionGate.locksGroup(sk);
const cover=action.id===SKILL_ID.みのがす||!['S','G','RS','RG'].includes(kind)?Infinity:kind==='S'||kind==='RS'?1:0;
form={attack,anti,remove,execute,at,group,locked,cover,key:JSON.stringify([attack,anti,remove,execute,at,group,locked,cover])};
if(pool)pool.set(action,form);
return form;
}
function solverMercyBlocks(combo,walk,at,room){
const{killTargets,mercyCertain}=walk,building=room!==undefined;
if(at>0&&walk.isMetal&&walk.planType==='mercy_first'&&!combo.some(v=>v.metalFirst)&&!findInlineFource(combo)){
if(building&&room<0)return true;
for(let gi=1;gi<killTargets.length;gi++){
const{hex}=killTargets[gi];
if(isMetalHex(hex))continue;
let chip=0,free=room,least=Infinity,hits=0;
for(let i=0;i<at;i++){
const v=combo[i],sk=lookupSkill(v.id);
if(!sk.dmg||!sk.dmg.rises||atkDecay(sk)||!(sk.target==='A'||v.supTarget&&v.tgtGroup===gi))continue;
const d=calcSkillDamage(sk,MIN_STATS,hex,null,actionPlus1(sk,v.equip),v.equip);
if(!d)continue;
const cost=d.max*SolverActionGate.hits(v);
if(cost>0&&sk.at[1]>=0&&v.at<sk.at[0]){
if(!building||--free<0)return true;
}else if(building&&!(v.supTarget&&mercyCertain[gi])){
least=Math.min(least,cost);hits++;
}else chip+=cost;
}
if(building&&hits>free)chip+=(hits-free)*least;
if(chip>=monHpMin(MONSTER_DB[hex].s[0]))return true;
}
}
return!building&&walk.guardedAfter&&combo.some((v,i)=>{const f=i>at&&solverBlockForm(v);return f&&f.attack&&!f.anti&&!f.remove;});
}
function solverBlockCoverage(rawCombo,targets,out){
const{openOther,openMetal,guardedOther,guardedMetal,largest,groupBlocks}=solverStructureStep(targets);
const checkCap=rawCombo[rawCombo.length-1].id!==SKILL_ID.みのがす;
let executed=0,cap=0,remover=false;
for(let ci=0;ci<rawCombo.length&&(openMetal||guardedMetal||guardedOther||!openOther);ci++){
if(!openMetal&&!guardedMetal&&remover&&cap>=guardedOther&&openOther)break;
const{attack,anti,at,group,locked,execute,remove,cover}=solverBlockForm(rawCombo[ci]);
const guarded=guardedOther+Math.max(0,guardedMetal-executed),covered=checkCap&&cap<guarded;
if(attack&&!anti&&(!openOther&&openMetal<=Math.max(0,executed-guardedMetal)||
covered&&!remove&&(at||locked&&groupBlocks[group]&&targets[group].count>cap))){
out.rejectLast=out.blockLast=ci;return false;
}
if(execute){executed++;remover=remover||anti;continue;}
if(anti||remove){
remover=true;
if(covered)cap+=cover||(group!==undefined&&targets[group]?targets[group].count:largest);
}
}
if(!remover&&(guardedOther||guardedMetal&&!executed)){out.rejectLast=Infinity;return false;}
return true;
}
function solverRouteSuffix(route,lastCI,assign){
const suffix=route.suffix||(route.suffix=new Int32Array(SOLVER_MAX_ACTIONS));
suffix[lastCI]=route.path[lastCI][assign[lastCI]].ends;
for(let i=lastCI-1;i>0;i--){
const move=route.path[i][assign[i]];
let valid=0;
for(let m=1;m<=route.full;m++)if(move.step[m]&suffix[i+1])valid|=1<<m;
if(i===SOLVER_ROUND_SIZE)valid&=route.removed?~(1<<route.full):1<<route.full;
suffix[i]=valid;
}
}
function solverReplayPrefix(neutral,lastCI,mercyFinal,raceMul,shaky,inspect,barrel,combo,skillDmg,forks){
if(!neutral.prefix)return null;
let cursor=solverMapEntry(neutral.prefix,[lastCI,mercyFinal?(raceMul<0?'':raceMul):-1,!!shaky,inspect,barrel].join('|'));
if(barrel)cursor=solverMapEntry(cursor,combo[lastCI]);
const frame=ci=>solverMapEntry(solverMapEntry(cursor,combo[ci]),skillDmg[ci].positional,()=>({next:new Map()}));
let ci=0,saved,checkpoint,oldForks,oldKills;
for(;ci<lastCI;ci++){
const row=frame(ci);
if(!row.state&&!row.failed)break;
forks.push(...row.forks);forks.kills.push(...row.kills);
if(row.failed)return row;
saved=row.state;cursor=row.next;
}
const keep=(()=>{checkpoint.forks=forks.slice(oldForks);checkpoint.kills=forks.kills.slice(oldKills);});
return{ci,saved,next(s,ci){
if(checkpoint){checkpoint.state=snapshot(s);keep();}
checkpoint=ci<lastCI?frame(ci):null;
if(checkpoint){cursor=checkpoint.next;oldForks=forks.length;oldKills=forks.kills.length;}
},fail(run){if(checkpoint){checkpoint.failed=run;keep();}}};
}
function solverReplayReject(combo,blockRule,assign,tableOf,stepOf,stepReason,lastCI){
return(targets,ci,sd,on,mul,lv,mainKilled)=>{
if(_solverUseStats&&blockRule&&!solverMayHit(combo[ci],sd.sk,targets[0],targets[0].groupIdx,sd.antiBlock))return true;
if(!solverWeaponPurposeOK(combo[ci],sd.sk,targets,tableOf,assign,ci,null,sd,on))return true;
const target=targets[0];
if(!sd.numeric)return false;
if(_solverUseStats&&ci<lastCI){
const step=stepOf(target,sd,ci,0,on,mul,lv);
return!!stepReason(ci,target,step,mainKilled)||mul>1&&!step.dead;
}
return!!stepReason(ci,target,null,mainKilled)&&stepOf(target,sd,ci,0,on,mul,lv).dead;
};
}
function solverRepeatedHits(combo,skillDmg,lastCI,inspect,total,eggCIs,tensionMul,hasFource){
let repeated=0,base=0;
if(lastCI>1&&!solverFieldMetal&&!inspect&&total>1&&total<=SOLVER_MAX_ACTIONS&&(_solverUseStats||!eggCIs.length&&tensionMul===1)&&!hasFource){
while(base<lastCI&&solverEggSource(combo[base]))base++;
repeated=base;
const{sk,tgt,hits}=skillDmg[base];
if(tgt==='S'&&hits===1&&sk.dmg&&!sk.dmg.st)while(repeated<lastCI&&skillDmg[repeated].sk===sk&&skillDmg[repeated].hits===1&&!combo[repeated].equip)repeated++;
}
return repeated>base+1?{base,repeated}:null;
}
function solverRepeatedTarget(repeats,forks,ci,index,s,save,mul){
if(ci>=repeats.repeated||!s.allAlive||(save?mul!==1:ci<=repeats.base||mul))return;
const code=(ci>repeats.base?s.chipKey:0)+(1<<(3*index));
if(save)s.chipKey=code;
if(ci<=repeats.base)return code;
if(!save)return forks.chips.has(code)?null:code;
if(forks.chips.has(code))return null;
forks.chips.add(code);
return code;
}
function solverFateKey(index,ahead,mainKilled){
return(index<<4|ahead.solo<<3|(ahead.left===1)<<2|mainKilled<<1|+solverGoldFound());
}
function solverAimIndices(field,mask,targets){
if(!mask)return targets.map(t=>t.index);
const aims=field.aims||(field.aims=[]);
return aims[mask]||(aims[mask]=targets.map(t=>t.index));
}
function solverShutApply(context,events){
const root=context.offShut||(context.offShut=new Map());
for(const[flag,keys,decay,cover]of events){
let node=solverMapEntry(root,flag);
for(const key of keys)node=solverMapEntry(node,solverInternVariant(key));
if(!cover){node.shut|=decay?2:1;continue;}
const leaf=solverMapEntry(node,decay?'D':'N');
if(leaf.cover)for(const key of cover)leaf.cover.add(key);else leaf.cover=new Set(cover);
}
}
function solverShutNote(context,flag,combo,{shut,cover},decay,lead,least){
const end=Math.max(least,lead&&shut<SOLVER_ROUND_SIZE?SOLVER_ROUND_SIZE:shut),event=[flag,combo.slice(0,end).map(v=>_solverVariantSegs.get(v).key),decay>>end?1:0,cover&&[...cover]];
solverShutApply(context,[event]);
if(context.shutLog)context.shutLog.push(event);
}
function solverShutHit(node,combo,decay,memo){
let known;
for(let i=0;node&&i<combo.length-1&&(memo||i<SOLVER_ROUND_SIZE);i++){
node=node.get(_solverVariantSegs.get(combo[i]).id);
if(node&&i<SOLVER_ROUND_SIZE&&node.shut&(decay>>i+1?2:1))return i+1;
const leaf=node&&i>=SOLVER_ROUND_SIZE&&node.get(decay>>i+1?'D':'N');
if(!leaf)continue;
known=known||solverNeutralLayouts(combo,memo.party,memo);
if(known.patterns.every(pattern=>leaf.cover.has(pattern.slice(0,2*i+1))))return-1;
}
return 0;
}
function solverWeaponMemo(sd,targets,on,requirements,key,ok,terms){
const memo=sd.purposes||(sd.purposes=new Map());
if(key!==undefined){memo.set(key,{ok,complete:!!requirements,terms});return;}
key=on?'F':'N';
for(const t of targets)key+=','+t.hex;
const row=memo.get(key);
if(row&&(!requirements||row.complete)){if(requirements&&row.terms)requirements.push(row.terms);return row.ok;}
return key;
}
function solverEquipmentIndex(prepare){
const prepared=new WeakMap();
return action=>{
let forms=prepared.get(action);
if(!forms){forms=prepare(action);prepared.set(action,forms);}
return forms;
};
}
function solverCachedEquipments(id,hexId){
const state=_solverDmgCache.search,block=solverBlockRuleEnabled(),key=JSON.stringify([id,hexId,_solverFieldHexes,block]);
let options=state.equipOptions.get(key);
if(options===undefined){
options={all:solverEquipChoices(id,hexId,block)};
state.equipOptions.set(key,options);
}
return options;
}
const _solverMinimumDamageBasis=solverFast&&new WeakMap(),_solverPartyKeys=solverFast&&new WeakMap();
function solverMinimumRecord(action,sk,hexId,chars,fource,priority,position){
const known=solverMapEntry(chars?_solverDmgCache.search.guaranteed:_solverMinimumDamageBasis,sk);
let statsKey=chars?solverMapEntry(_solverPartyKeys,chars,()=>JSON.stringify(chars.map(c=>c.stats))):priority||null;
if(position>1)statsKey=position+'|'+statsKey;
const lows=solverMapEntry(_solverDmgCache.search.guaranteed,statsKey),lowKey=sk.id+'|'+hexId+'|'+(action.equip||'')+'|'+(action.needle?1:0)+'|'+(fource===undefined?'*':fource||'')+(priority===undefined?'':'|fixed');
return{known,statsKey,lows,lowKey};
}
function solverKillerKey(action,hex,stats,statsOn){return JSON.stringify(statsOn?['on',action.id,action.at,action.equip||'',hex,stats]:[action.id,action.at,action.equip||'',hex]);}
function solverKillerDominated(action,hex,sk,basic,repSk){
const mon=MONSTER_DB[hex],eq=basic.equip,weapon=SOLVER_WEAPON_INFO[eq];
const elem=sk.el&&mon?mon.s[sk.el]:100,repElem=repSk.el&&mon?mon.s[repSk.el]:100;
return mon&&weapon&&weapon.ready&&!repSk.dmg&&!repSk.fixedDmg&&!METAL_ONLY_WEAPONS.has(eq)&&
(sk.mul||1)<=(repSk.mul||1)&&solverTypeMul(sk,action.equip,mon)<=solverTypeMul(repSk,eq,mon)&&
elem>=0&&elem<=repElem&&actionPlus1(sk,action.equip)<=actionPlus1(repSk,eq);
}
function solverPaperDamageUpperBound(combo,hexId,tensionMul,fEls,ids,actionIndex=-1,position=1,checkPurpose=false){
const state=_solverDmgCache.search,mul=tensionMul>1?tensionMul:1;
const bounds=solverMapEntry(solverMapEntry(solverMapEntry(solverMapEntry(state.paper,hexId),fEls),position),mul);
let total=0;
for(let ci=actionIndex<0?0:actionIndex,end=actionIndex<0?combo.length:actionIndex+1;ci<end;ci++){
const action=combo[ci];
if(isSolverNonDamageRemoval(action))return actionIndex<0?Infinity:{min:Infinity,max:Infinity};
if(!(action.at>0))continue;
const key=checkPurpose?ids[ci]+'|purpose':ids[ci];
let best=bounds.get(key);
if(best===undefined){
const sk=lookupSkill(action.id);
let high=0,lastAtk;
if(!sk||!MONSTER_DB[hexId]||sk.dmg&&!sk.dmg.rises){best=high=Infinity;}
else{
best=0;
const hits=SolverActionGate.hits(action),boost=solverEggDamageAction(action,sk)?mul:1;
const def=MONSTER_DB[hexId].s[2],stats=[EXT_STATS];
if(!sk.dmg&&!sk.fixedDmg)for(const ratio of SOLVER_DEF_RATIOS){
const edge=Math.floor(def/ratio);
if(edge>=solverStatMin('atk',action.equip||solverDefaultEquip(sk))&&edge<999)stats.push({...EXT_STATS,atk:edge});
}
const forces=fEls?[null,fEls]:[null];
if(checkPurpose&&(sk.target==='S'||isSolverRandomTargetSkill(sk))&&!sk.dmg&&!weaponMetaValue(action.equip||solverDefaultEquip(sk),'fixedDmg')&&!(solverFieldMetal&&isMetalHex(hexId))){
const lows=solverStatMin('atk',action.equip||solverDefaultEquip(sk)),ends=stats.map(st=>st.atk).sort((a,b)=>a-b),eff=actionPlus1(sk,action.equip);
stats.length=0;lastAtk=-1;
for(const els of forces){
let lo=lows;
const allowed=atk=>{
const hit=calcSkillDamage(sk,{atk},hexId,els,eff,action.equip,position);
return!!hit&&solverWeaponPurposeOK(action,sk,[{hex:hexId}],[{[hexId]:{hit}}],null,ci);
};
for(const hi of ends){
if(lo<=hi&&allowed(lo)){
const atk=allowed(hi)?hi:binarySearchTrue(lo,hi,allowed,'max');
stats.push({atk});lastAtk=Math.max(lastAtk,atk);
}
lo=hi+1;
}
}
}
for(const st of stats)for(const els of forces){
const range=calcSkillDamage(sk,st,hexId,els,actionPlus1(sk,action.equip),action.equip,position);
if(!range||!Number.isFinite(range.min)||!Number.isFinite(range.max)){best=high=Infinity;break;}
const damage=solverActionDamage(sk,hexId,els,range,hits,boost,99);
best=Math.max(best,damage.min);high=Math.max(high,damage.max);
}
}
best=lastAtk===undefined?{min:best,max:high}:{min:best,max:high,lastAtk};
bounds.set(key,best);
}
if(actionIndex>=0)return best;
total+=best.max;
}
return total;
}
function solverStatEstimate(combo,hexId,mul,fEls,fource,solve){
const state=_solverDmgCache.search,store=_solverGoldState&&_solverGoldState.estimates||state;
const ids=solverComboActionSignature(combo,true).split('\x1e');
const reqKey=JSON.stringify(ids)+'|'+JSON.stringify([hexId,mul,fEls,!!fource]);
const known=store.requirements.get(reqKey);
if(known!==undefined)return known;
if(solverPaperDamageUpperBound(combo,hexId,mul,fEls,ids)<monHpMin(MONSTER_DB[hexId].s[0])){store.requirements.set(reqKey,null);return null;}
const result=solve({state,store,hexId,mul,fEls,ids,rows:[],all:ids.slice().sort().join('\x1d')});
store.requirements.set(reqKey,result);
return result;
}
function solverStatDamageTable(memo,ci,key,value,evaluate){
const slot=key||'';
const{rows,state,ids,hexId,fEls}=memo;
let table=rows[ci]&&rows[ci][slot];
if(!table){
table=solverMapEntry(state.damage,ids[ci]+'|'+JSON.stringify([hexId,fEls,slot]));
if(!rows[ci])rows[ci]={};rows[ci][slot]=table;
}
let damage=table.get(value);
if(damage===undefined)table.set(value,damage=evaluate(ci,key,value));
return damage;
}
function solverTensionRecord(damage,ci,mul,boost){
if(!damage.hit)return boost(damage,ci);
const saved=damage.byTension||(damage.byTension={});
return saved[mul]||(saved[mul]=boost(damage,ci));
}
function solverStatFinisher(memo,key,fi,hits,finish){
const{store,ids,hexId,mul,fEls,all}=memo;
const byKey=key?solverMapEntry(solverMapEntry(solverMapEntry(solverMapEntry(store.finisher,hexId),fEls),mul),key):store.finisher;
const finKey=key?all+'|'+ids[fi]:'fixed|'+ids[fi]+'|'+JSON.stringify([hexId,mul,fEls,hits]);
let saved=byKey.get(finKey);
if(saved===undefined||saved&&saved.capS===undefined)byKey.set(finKey,saved=finish(saved));
return saved;
}
function solverStatTotals(memo,key,value,total){
const{store,hexId,fEls,all}=memo;
if(memo.totalsKey!==key){memo.totalsKey=key;memo.totals=solverMapEntry(solverMapEntry(solverMapEntry(solverMapEntry(store.aggregate,hexId),fEls),key),all);}
const table=memo.totals;
let sum=table.get(value);
if(sum===undefined)table.set(value,sum=total(key,value));
return sum;
}
function solverMetalChipFixed(e,c,ci,targets){
if(solverFieldMetal&&c[0].metalFirst&&e.conditionProof.rating==='gold'&&
c.every((v,i)=>i>=ci||isMetalExecutionAction(v))&&solverChipActionIndex(c,e.conditionProof.actionResults,e.finish)===ci){
const sk=lookupSkill(c[ci].id),ids=solverComboActionSignature(c,true).split('\x1e');
let left=ci;
for(const t of targets){
if(isMetalHex(t.hex))left-=t.count||1;
else if(solverTargetImmuneToElement(sk.el,t.hex)||solverPaperDamageUpperBound(c,t.hex,1,null,ids,ci).min>=MONSTER_DB[t.hex].s[0]){left=-1;break;}
}
return left===0;
}
return false;
}
function solverElementRecord(targets){
const field=_solverDmgCache.search.blockFields.get(targets);
return field&&(field.immune||(field.immune=[]));
}
function solverStructureField(groups,v){
const fields=_solverDmgCache.search.blockFields;
let field=fields.get(groups);
if(!field)fields.set(groups,field=solverStructureGroups(groups));
if(v===true&&!field.masks){
const targets=buildSimInstances(groups),full=(1<<targets.length)-1,masks=field.masks=[];
for(let mask=1;mask<=full;mask++)masks[mask]=mask===full?targets:targets.filter((t,i)=>mask>>i&1);
field.transitions=new Map();
}
return field;
}
function solverStructureBounds(s,v,field,move,bounds,estimate){
if(typeof v==='number'){
let next=0;
if(bounds&&bounds.last){
const{full,width,last,gold}=bounds,stride=(full+1)*width;
const range=estimate?bounds.estimate:bounds.range,source=estimate&&v===bounds.fixed+1?bounds.range:range;
if(!field.edges&&v===last)return field.ends&s;
for(let m=s;m;m&=m-1){
const mask=31-Math.clz32(m&-m),start=(v-1)*stride+width*mask;
if(!field.edges){
for(let to=field.step[mask];to;to&=to-1){
const left=31-Math.clz32(to&-to),dst=v*stride+width*left;
for(let i=0;i<width;i++)range[dst+i]=source[start+i];
next|=1<<left;
}
continue;
}
if(v===last?!(field.ends&(m&-m)):!field.step[mask])continue;
edges:for(const edge of field.edges[mask]){
let can=edge.can,must=0,uncertain=0;
if(v===last?can!==mask:!edge.next)continue;
for(let bits=edge.hit;bits;bits&=bits-1){
const i=31-Math.clz32(bits&-bits),d=edge.damage[i],p=start+2*i;
if(d.head>=source[p+1])continue edges;
if(d.kill<source[p]){
if(v===last&&(gold||uncertain++||bounds.lowOffset&&d.min<source[start+bounds.lowOffset+i]))continue edges;
can&=~(1<<i);
}
if(d.chip>=source[p+1])must|=1<<i;
}
if(v===last)return 1;
for(let to=edge.next;to;to&=to-1){
const left=31-Math.clz32(to&-to);
if(left&must||(mask^left)&~can)continue;
const dst=v*stride+left*width,merge=next&1<<left;
for(let bits=left;bits;bits&=bits-1){
const i=31-Math.clz32(bits&-bits),d=edge.damage[i],p=start+2*i,q=dst+2*i;
const hp=source[p]-(d?d.kill:0),low=source[p+1]-(d?d.chip:0);
if(!merge||hp<range[q])range[q]=hp;
if(!merge||low>range[q+1])range[q+1]=low;
if(bounds.lowOffset){
const k=bounds.lowOffset+i,min=source[start+k]-(d?d.min:0);
if(!merge||min<range[dst+k])range[dst+k]=min;
}
}
next|=1<<left;
}
}
}
}else for(let m=s;m;m&=m-1)next|=field.step[31-Math.clz32(m&-m)];
if(v===SOLVER_ROUND_SIZE){const start=1<<(field.step.length-1);next&=move?start:~start;}
return next;
}
const{full,targets,main}=field,row=move||(s.route={step:new Uint32Array(full+1),ends:0}),step=row.step;
for(let mask=1;mask<=full;mask++){
edges:for(const edge of s[mask]){
let next=0;
let can=edge.can,must=0;
for(let i=0;i<targets.length;i++){
const d=edge.damage[i];
if(!d)continue;
const t=targets[i];
if(d.head>=t.hpLow)continue edges;
if(d.chip>=t.hpLow)must|=1<<i;
if(SolverActionGate.hitRejectReason(t,d.min))can&=~(1<<i);
}
if(field.actors)edge.can=can;
if(can===mask)row.ends|=1<<mask;
if(field.actors)for(let bits=can;bits;bits&=bits-1){
const i=31-Math.clz32(bits&-bits);
if(SolverActionGate.hitRejectReason(targets[i],edge.damage[i].kill))can&=~(1<<i);
}
if(edge.random||v.earlyKill||must&~can)continue;
for(let take=can;;take=(take-1)&can){
if(take!==mask&&(take&must)===must&&(!take||(mask&main)!==main||take&main))next|=1<<(mask^take);
if(!take)break;
}
step[mask]|=next;
if(field.actors)edge.next=next;
}
}
return row;
}
function solverMaskHits(combo,ci,ids,boost,fEls,field,masks,mixedMetal,priority,party,live){
const v=combo[ci],sk=lookupSkill(v.id),random=isSolverRandomTargetSkill(sk),info={sk,tgt:SolverActionGate.targetKind(sk),random,metalAction:solverFieldMetal&&isMetalActionSkill(v)};
const byTarget=field.map(()=>[]),eq=v.equip,anti=sk&&sk.blk!==0&&solverActionAntiBlock(v),plus=eq&&sk&&!weaponMetaValue(eq,'fixedDmg')?actionPlus1(sk,eq):0,soft={};
const idle=!!eq&&eq!=='miss'&&!solverUseStatsEnabled()&&!weaponMetaValue(eq,'falcon')&&!weaponMetaValue(eq,'fixedDmg')&&!METAL_ONLY_WEAPONS.has(eq)&&!(plus&&sk.metal);
return masks.map((alive,mask)=>{
if(party&&mask!==masks.length-1&&mask&~live)return;
const pick=SolverActionGate.targets(alive,v,info,true),row=[];
for(const group of pick.reason?[]:pick.options||[pick.targets]){
if(!mixedMetal||!group.some(t=>t.metal)){
const n=group.length-solverElementWhiffCount(sk.el,group);
if(v.aoeK!==undefined&&v.aoeK!==n||SolverActionGate.atError(v,sk,n))continue;
}
if(solverBlockRuleEnabled()&&!solverActionAntiBlock(v,sk)&&group.some(t=>MONSTER_DB[t.hex].s[4]>0))continue;
if(idle&&(v.priSwap||!group.some(t=>{
if(anti&&MONSTER_DB[t.hex].s[4]>0)return true;
if(t.metal)return!!plus;
if(solverTypeMul(sk,eq,MONSTER_DB[t.hex],true)>1)return true;
if(plus&&!(t.hex in soft))soft[t.hex]=(fEls?[null,fEls]:[null]).some(force=>{const d=calcSkillDamage(sk,{...MIN_STATS,atk:solverStatMin('atk',eq,!!priority)},t.hex,force,plus,eq);return!d||!(d.min>d.plus1Eff);});
return!!plus&&soft[t.hex];
})))continue;
const damage=[];let hit=0,can=0;
for(let pos=0;pos<group.length;pos++){
const target=group[pos];
if(mixedMetal&&target.metal)continue;
const t=field.indexOf(target),hits=byTarget[t];
let d=hits[pos];
if(d===undefined&&party)d=hits[pos]=solverMinimumDamageBound(v,target.hex,party,null,false,false,pos+1);
if(d===undefined){
const bound=solverPaperDamageUpperBound(combo,target.hex,boost,fEls,ids,ci,pos+1,priority!==undefined&&(sk.metal||mixedMetal&&plus));
if(bound.lastAtk!==undefined&&bound.lastAtk<solverStatMin('atk',v.equip,priority))d=null;
else{
const low=pos&&atkDecay(sk)?null:solverMinimumDamageBound(v,target.hex,null,fEls,!!priority,priority!==undefined);
d={min:bound.min,max:bound.max,chip:low?low.chip:0,head:low&&priority!==undefined?low.head:0,spread:low?low.spread:0,
killer:!SolverActionGate.hitRejectReason(target,bound.max)&&(priority===undefined||target.groupIdx||solverKillerFormOK(v,target.hex,null))};
}
hits[pos]=d;
}
if(!d)break;
hit|=1<<t;damage[t]=d;if(d.killer)can|=1<<t;
}
if(hit||mixedMetal)row.push({hit,can,damage,random});
}
return row;
});
}
function solverWalkPruning(variants,walk,ordered,round,priority,limits){
if(walk.isMetal||!walk.killTargets||walk.T<=1)return{};
const state=solverStructureStep(walk),metals=state.metalSups,K=walk.effMon;
const need=(need,exact,value)=>{
const n=variants.length,values=new Int32Array(n),most=new Int32Array(n+1);
if(need<0)most[n]=need;
for(let i=n-1;i>=0;i--){most[i]=most[i+1];if(variants[i].at>0){values[i]=value(variants[i],i);most[i]=Math.max(most[i],values[i]);}}
return{values,most,need,exact};
};
let before,removal,chips,after,spent;
if(!ordered&&round&&!solverFieldMetal&&walk.planType==='mercy_first'){
solverStructureStep(state,ACT_MERCY);
state.hitCap=walk.T;
const capacity=state.otherMax,chars=solverUseStatsEnabled()?readCharStatsFromDom():null,values=new Uint8Array(variants.length);
const targets=walk.killTargets,main=targets[0],initial=solverStructureStep(walk);
if(round===2)after={maxOnly:true,need:SOLVER_ROUND_SIZE-1,values:new Uint8Array(variants.length)};
const field=chars&&solverStructureStep(targets,true),masks=chars&&field.masks,full=chars&&masks.length-1,all=chars&&masks[full];
let live=0,peak=0;
if(chars){
let room=0;
for(let i=0;i<all.length;i++){
const t=all[i];
room+=t.hpLow-1;
if(!walk.mercyCertain||!walk.mercyCertain[t.groupIdx]){live|=1<<i;peak=Math.max(peak,t.hpLow);}
}
chips={limit:peak,values:new Int32Array(variants.length)};
spent={maxOnly:true,need:room+capacity*peak,values:new Int32Array(variants.length)};
}else if(capacity===1){
const room=targets.reduce((sum,t)=>sum+t.count*(monHpMin(MONSTER_DB[t.hex].s[0])-1),0);
chips={limit:monHpMin(MONSTER_DB[main.hex].s[0]),values:new Int32Array(variants.length),field:{limit:room+1,values:new Int32Array(variants.length)}};
}
before=variants.map((v,i)=>{
if(!(v.at>0))return false;
if(chars){
if(limits&&!limits.search.reachesDepth(0,limits.bat-v.at,0,limits.slots-1,true))return false;
const forms=getSkillEquipOpts(v.id,main.hex,'screen',v);
let pre=false,post=false,last=true,least=capacity+1,low=Infinity,charge=Infinity;
for(const u of forms){
const lock=getSkillClassLock(u),party=lock?chars.filter(c=>c.job===12||lock.includes(c.job)):chars;
if(!party.length)continue;
const edges=solverMaskHits([u],0,null,1,null,all,masks,false,false,party,live),stop=u.earlyKill||solverRandomLast(u);
for(let mask=full;mask;mask=mask===full&&live!==full?live:(mask-1)&live){
const early=mask===full;
if(early&&stop)continue;
rows:for(const edge of edges[mask]){
let removed=0,cost=0,single=0;
for(let bits=edge.hit;bits;bits&=bits-1){
const i=31-Math.clz32(bits&-bits),d=edge.damage[i];
if(d.head>=all[i].hpLow)continue rows;
if(d.chip>=all[i].hpLow){if(early)continue rows;removed++;cost+=peak;}
else cost+=d.chip;
if(!early&&edge.hit===mask&&masks[mask].length===1)single=d.chip;
}
if(early)pre=true;else post=true;
least=Math.min(least,removed);
charge=Math.min(charge,cost);
if(early||!stop&&removed<masks[mask].length){last=false;low=Math.min(low,single);}
}
}
}
values[i]=least;
if(after&&!pre)after.values[i]=1;
chips.values[i]=last?peak:low;
spent.values[i]=charge;
return!post;
}
const mustPrecede=!solverStructureStep(state,v),sk=lookupSkill(v.id);
initial.hitCap=0;
const finish=v.earlyKill||solverRandomLast(v);
let post=finish||!solverStructureStep(initial,v),floor=0,fieldFloor=Infinity;
if(finish)values[i]=1;
const magic=sk&&sk.dmg&&sk.dmg.rises;
if((magic||chips&&priority)&&!isSolverNonDamageRemoval(v)&&v.equip!=='miss'&&!atkDecay(sk)){
const forms=[v];
if(priority&&!v.needle&&(!v.equip||WEAPON_META[v.equip]&&WEAPON_META[v.equip].generic))
for(const o of getSkillEquipOpts(v.id,main.hex))forms.push({...v,...o});
let least=2;
for(let j=0;j<targets.length;j++){
const t=targets[j];
if(!solverMayHit(v,sk,t,j))continue;
let chip=Infinity,removes=2;
for(const form of forms){
const d=solverMinimumDamageBound(form,t.hex,null,undefined,!!priority);
chip=Math.min(chip,d.chip);removes=Math.min(removes,d.removal);
}
fieldFloor=Math.min(fieldFloor,chip);least=Math.min(least,removes);
if(!j)floor=chip;
if(sk.target==='A'&&removes)post=true;
}
if(least){
values[i]=magic?Math.max(1,v.aoeK||0):1;
if(mustPrecede||magic&&least>1)values[i]=capacity+1;
post=true;
}
}
if(mustPrecede&&post)values[i]=capacity+1;
if(after&&post)after.values[i]=1;
if(chips&&(post||sk.target==='A'||v.tgtGroup===0&&SolverActionGate.locksGroup(sk))&&(!MONSTER_DB[main.hex].s[4]||solverActionAntiBlock(v,sk)))chips.values[i]=floor;
if(chips&&fieldFloor!==Infinity)chips.field.values[i]=post?floor:fieldFloor;
return mustPrecede;
});
removal={capacity,values};
}
if(ordered&&!solverFieldMetal&&_solverUseStats){
state.hitCap=walk.T;
const{T,killTargets:groups}=walk,all=walk.planType==='kill_all',hex=groups[0].hex;
const chars=readCharStatsFromDom(),values=new Uint8Array(variants.length),low=all&&new Int32Array(variants.length);
let peak=0,room=0;
chips={limit:0,values:new Int32Array(variants.length)};
for(const t of groups){
const hp=monHpMin(MONSTER_DB[t.hex].s[0]);
if(all)chips.limit=Math.max(chips.limit,hp);
room+=t.count*(hp-1);
}
if(all)chips.last=true;
else chips.limit=room+1;
for(let i=0;i<variants.length;i++){
const v=variants[i];
if(!(v.at>0)||round&&v.at>round)continue;
if(limits&&!limits.search.reachesDepth(0,round-v.at,0,limits.slots-1,true))continue;
const forms=v.equip||v.needle?[v]:getSkillEquipOpts(v.id,hex,'screen',v);
let least=T+1,chip=Infinity,width=T,final=all,single=all;
choices:for(const u of forms){
const sk=lookupSkill(u.id),lock=getSkillClassLock(u);
const party=lock?chars.filter(c=>c.job===12||lock.includes(c.job)):chars;
if(lock&&!party.length)continue;
if(!solverStructureStep(state,u))continue;
const stop=u.earlyKill||solverRandomLast(u),decay=atkDecay(sk),n=u.aoeK||1;
if(!stop&&sk.target!=='A'&&(sk.target!=='G'||groups.length!==1))final=false;
if(!final||u.aoeK!==1)single=false;
width=Math.min(width,n);
for(let j=0;j<groups.length;j++){
const t=groups[j];
if(!solverMayHit(u,sk,t,j)||u.needDeath0&&!solverNeedleTargetOK(t.hex))continue;
if(final&&decay&&n<T&&sk.el&&MONSTER_DB[t.hex].s[sk.el]<100)final=single=false;
const d=solverMinimumDamageBound(u,t.hex,party,null,!!priority);
if(d.removal>1)continue;
const last=decay&&n>1&&d.chip?solverMinimumDamageBound(u,t.hex,party,null,!!priority,false,n):d;
if(stop||d.removal&&last.removal)least=Math.min(least,n);
else{
least=0;chip=Math.min(chip,d.chip,last.chip);
if(!chip)break choices;
}
}
}
values[i]=least;
if(!all)chips.values[i]=least?0:chip;
else if(!least){
low[i]=chip*width;peak=Math.max(peak,chip);
if(single)chips.values[i]=chip;
}else if(final)chips.values[i]=chips.limit;
}
removal={capacity:T,values};
if(!all)return{removal,chips};
if(peak)after=need(-room-T*peak,false,(v,i)=>values[i]?-peak*values[i]:-low[i]);
}
let finish;
if(priority&&ordered&&walk.planType==='kill_all'){
state.hitCap=walk.T;
const{killTargets:groups,T}=walk,full=(1<<T)-1,{masks}=solverStructureStep(groups,true),field={full,targets:masks[full],main:(1<<groups[0].count)-1},hexId=groups[0].hex;
const moves=new Map(),slots=[],previous=new Uint8Array(SOLVER_MAX_ACTIONS),limit=1<<SOLVER_MAX_ACTIONS;
const reach=new Uint32Array(limit),count=new Uint8Array(limit);
for(let i=1;i<limit;i++)count[i]=count[i>>1]+(i&1);
const prepare=v=>{
const forms=[v],row={step:new Uint32Array(full+1),ends:0,r:Infinity};
if(!v.needle&&!v.equip)for(const kind of['plain','multiplier'])for(const o of getSkillEquipOpts(v.id,hexId,kind))forms.push({...v,...o});
for(const form of forms){
const id=solverSavedVariant(form,true),states=solverMaskHits([form],0,[id],1,null,field.targets,masks,false,true);
row.r=Math.min(row.r,solverOrder.rank(form,hexId,null,false,true));
solverStructureStep(states,form,field,row);
}
moves.set(v,row);
return row;
};
finish=(c,same)=>{
let best=Infinity;
for(let i=0;i<c.length;i++){
const v=c[i];
slots[i]=moves.get(v)||prepare(v);
previous[i]=0;
for(let j=i-1;j>=0;j--)if(slots[j]===slots[i]){previous[i]=1<<j;break;}
}
reach.fill(0);reach[0]=1<<full;
for(let used=0;used<limit-1;used++){
const alive=reach[used];
if(!alive)continue;
for(let rest=limit-1-used;rest;rest&=rest-1){
const bit=rest&-rest,i=31-Math.clz32(bit);
if(previous[i]&&!(used&previous[i]))continue;
const s=slots[i],dest=used|bit;
if(dest===limit-1){if(alive&s.ends&&s.r<best)best=s.r;continue;}
reach[dest]|=solverStructureStep(alive,count[dest],s,same);
}
}
return best;
};
}
return{removal,chips,finish,needs:[need(K,false,v=>solverActionReach(v,K,state.largest)),...(after?[after]:[]),...(spent?[spent,{maxOnly:true,need:round*SOLVER_ROUND_SIZE-1,values:before}]:[]),...(metals?[need(metals,true,v=>isMetalExecutionAction(v)?1:0)]:[])],structure:ordered&&(!_solverUseStats||solverFieldMetal)?state:null,canon:walk.killTargets,before,round};
}
function solverPartyCannotClear(combo,search,tensionMul,fourceEls,screen){
const{chars,targets,hexId}=search,mon=MONSTER_DB[hexId];
if(!chars||!mon||!targets)return false;
const opening=search.opening,bounds=Array.isArray(screen)&&screen,mercy=_solverGoldState&&_solverGoldState.walk&&_solverGoldState.walk.planType==='mercy_first'&&combo.length>SOLVER_ROUND_SIZE;
if(!bounds&&combo.some(v=>isSolverNonDamageRemoval(v,false)&&(!mercy||v.id!==SKILL_ID.みのがす)))return false;
if(groupTotal(targets)>1){
const lead=solverFieldMetal&&combo[0].metalFirst;
if(solverFieldMetal&&(combo.length<=SOLVER_ROUND_SIZE||_solverGoldState.walk.planType!=='kill_all')||!opening&&!mercy&&!lead&&combo.some(solverRandomLast))return false;
const{instances,uniqueHexes}=opening?search.fieldInfo:buildSimInstances(targets,true),gold=screen==='rank'||solverGoldFound(),lit=getFourceEls(combo,fourceEls);
let eggs=0,need=0,slack=0;
if(!bounds)for(const v of combo)if(solverEggSource(v))eggs++;
if(screen&&!bounds)eggs+=(opening?SOLVER_ROUND_SIZE:SOLVER_MAX_ACTIONS)-combo.length;
for(const t of instances)if(!t.metal&&(!mercy||!t.death)){need+=t.hp;if(!gold)slack=Math.max(slack,t.hp-t.hpLow);}
need-=slack;
const base=combo.length>SOLVER_ROUND_SIZE?3:2,extra=!eggs&&tensionMul>1,charges=eggs||+extra,stride=base**chars.length,size=stride*(1+charges);
const ceiling=!opening&&(gold?(search.goldCeiling||(search.goldCeiling=new Map())):(search.ceiling||(search.ceiling=new Map())));
if(solverGoldFound())search.ceiling=null;
const table=opening?(search.tables[charges]||(search.tables[charges]=new WeakMap())):
solverMapEntry(ceiling,(screen?'all':'')+base+'|'+lit+'|'+charges+'|'+(extra?tensionMul:1),()=>new WeakMap());
const best=table.best||(table.best=new Float64Array(size)),queue=table.queue||(table.queue=new Int32Array(size));
const totals=(base===3||opening)&&(table.totals||(table.totals=new Float64Array(targets.length))),moves=table.moves||(table.moves=[]);
const groups=totals&&(table.groups||(table.groups=instances.filter((t,i)=>!i||t.groupIdx!==instances[i-1].groupIdx)));
if(totals){
const select=table.focus===undefined;
if(select)table.focus=-1;
for(let g=0;g<groups.length;g++){
const t=groups[g],cost=totals[g]=(targets[g].count||1)*t.hp-(gold?0:t.hp-t.hpLow);
if(select&&table.focus<0&&!t.metal&&(!mercy||!t.death)&&cost*2>need){table.focus=g;table.cost=cost;table.focusBest=new Float64Array(size);}
}
}
const focus=table.focusBest;
let count=0,killable=0,rank=5242879,least=Infinity,forced;
for(const action of combo){
if(!(action.at>0)||solverFieldMetal&&isMetalExecutionAction(action))continue;
let choices=table.get(action);
if(!choices){
table.set(action,choices=[]);
if(totals){choices.high=new Float64Array(totals.length);choices.killable=0;}
const forms=screen&&(opening&&search.equips.get(action)||getSkillEquipOpts(action.id,hexId,'screen',action));
if(opening)search.equips.set(action,forms);
if(forms&&!opening)choices.rank=5242879;
for(let j=0;j<(forms?forms.length:1);j++){
const v=forms?forms[j]:action;
if(forms&&!opening)choices.rank=Math.min(choices.rank,solverOrder.rank(v,hexId,chars,false,true));
const sk=lookupSkill(v.id),lock=getSkillClassLock(v),hits=SolverActionGate.hits(v),max=solverEggDamageAction(v,sk)?charges:0;
for(let a=0;a<chars.length;a++){
const actor=chars[a],step=base**a;
if(lock&&actor.job!==12&&!lock.includes(actor.job))continue;
const orders=solverActionDamageOrders(v,sk,hits,actor,uniqueHexes,instances.length,lit);
for(let e=0;e<=max;e++){
const mul=e?extra?tensionMul:getTensionTier(e).mul:1;
let value=0,peak=0,direct=0;
for(let g=0;g<targets.length;g++){
const{hex,count=1}=targets[g];
if(solverFieldMetal&&groups[g].metal||mercy&&targets[g].death||!solverMayHit(v,sk,targets[g],g,solverActionAntiBlock(v,sk)||!solverBlockRuleEnabled()))continue;
let top=0;
for(const row of orders)for(let on=lit?1:0;on>=0;on--){
const r=(on?row.dmgF:row.dmg)[hex];
if(!r.max&&mul>1)peak=Infinity;
if(r.hit)top=Math.max(top,(mul===1?r:solverActionDamage(sk,hex,on?lit:null,r.hit,hits,mul,actorLv(chars,null,a)))[gold?'min':'max']);
}
const hp=MONSTER_DB[hex].s[0];
top=Math.min(top,hp);
if(totals){
const cap=sk.target==='A'||sk.target==='G'?count*top:top;
if(g===table.focus)direct=cap;
if(cap>choices.high[g])choices.high[g]=cap;
if(!SolverActionGate.hitRejectReason(groups[g],top))choices.killable|=1<<g;
}
peak=Math.max(peak,top);
if(sk.target==='A')value+=count*top;
else value=Math.max(value,sk.target==='G'?count*top:top);
}
if(v.aoeK!==undefined&&peak!==Infinity)value=Math.min(value,v.aoeK*peak);
const key=step+e*stride;
let k=0;
if(forms)for(;k<choices.length&&choices[k+1]!==key;k+=4);
if(!forms||k===choices.length)choices.push(step,key,value,direct);
else{
if(value>choices[k+2])choices[k+2]=value;
if(direct>choices[k+3])choices[k+3]=direct;
}
}
}
}
if(opening){
let top=0,peak=0;
for(let i=0;i<choices.length;i+=4){
if(choices[i+1]<stride)top=Math.max(top,choices[i+2]);
else peak=Math.max(peak,choices[i+2]);
}
table.need=need;
choices.upper=top;choices.extra=peak-top;
}
}
moves[count++]=choices;
if(screen&&!opening){
if(lead&&(action.earlyKill||solverRandomLast(action))){if(forced)return true;forced=action;rank=choices.rank;}
else if(!forced)rank=Math.min(rank,choices.rank);
}
if(totals&&!bounds){
killable|=choices.killable;
for(let g=0;g<totals.length;g++)totals[g]-=choices.high[g];
}
}
if(bounds){
const values=new Int32Array(combo.length);
for(let i=0;i<combo.length;i++){
const row=table.get(combo[i]);
if(row)for(let j=2;j<row.length;j+=4)values[i]=Math.max(values[i],row[j]);
}
bounds.push({need,values});
if(groups.filter(t=>!t.death).length>1)for(let g=0;g<groups.length;g++){
const t=groups[g];
if(!t.death)bounds.push({need:totals[g],
values:Int32Array.from(combo,v=>v.at>0?table.get(v).high[g]:0)});
}
return false;
}
if(totals)for(let g=0;g<totals.length;g++){
const t=groups[g];
if(t.metal||mercy&&t.death)continue;
if(!(killable>>g&1)||totals[g]>0)return true;
}
let fixed=0;
if(lead&&!combo.some(_actionPri))for(let i=0;i<SOLVER_ROUND_SIZE&&combo[i].metalFirst;i++)fixed+=base**i;
best.fill(-1);queue[0]=fixed;best[fixed]=0;
if(focus)focus.fill(0);
let start=0,end=1;
for(let i=0;i<count;i++){
const choices=moves[i],stop=end;
for(;start<stop;start++)for(let j=0;j<choices.length;j+=4){
const state=queue[start],next=state+choices[j+1];
if(next>=size||Math.floor(state/choices[j])%base===base-1)continue;
if(fixed&&screen&&next>=stride&&combo.length===SOLVER_MAX_ACTIONS-1&&next%base>1)continue;
const total=best[state]+choices[j+2];
if(best[next]<0)queue[end++]=next;
if(best[next]<total)best[next]=total;
if(focus){
const part=focus[state]+choices[j+3];
if(part>focus[next])focus[next]=part;
}
if(best[next]>=need&&(!focus||focus[next]>=table.cost)){
if(!screen||opening)return false;
least=Math.min(least,Math.floor(next/stride));
if(!least){combo.finishRank=rank;return false;}
}
}
if(stop===end)return true;
}
if(least===Infinity)return true;
combo.finishRank=least*16777216+rank;
return false;
}
if(!search.lone||!targets.length)return false;
const last=combo.length-1;
if(combo.some((v,e)=>{
if(!solverEggSource(v))return false;
const self=v.id===SKILL_ID.ためる,own=solverRoundStart(e);
if(e>=last||self&&own===solverRoundStart(last))return true;
for(let start=own;start<=last;start+=SOLVER_ROUND_SIZE){
let busy=0;
for(let ci=Math.max(start,e+1);ci<Math.min(start+SOLVER_ROUND_SIZE,last);ci++)if(!solverEggPass(combo[ci]))busy++;
if(busy>(start===own&&!self?2:3))return true;
}
return false;
}))return true;
const els=getFourceEls(combo,fourceEls),lit=els&&els.length?els:null;
let eggs=0;
for(const v of combo)if(solverEggSource(v))eggs++;
const mul=Math.max(tensionMul,eggs?getTensionTier(eggs).mul:1);
const memo=search.cannotClear||(search.cannotClear=new Map()),table=solverMapEntry(solverMapEntry(memo,screen?true:lit),mul);
const hexes=search.uniqueHexes||(search.uniqueHexes=[hexId]),gold=solverGoldFound(),hp=mon.s[0],low=monHpMin(hp),need=gold?hp:low,threshold=hp-low;
const rows=memo.rows||(memo.rows=[]);
let count=0,first=0,upper=0,gain=0,ordered=true;
for(let ci=0;ci<=last;ci++){
const v=combo[ci];
if(!(v.at>0))continue;
if(screen&&last===0)return solverSingleHitBounds(v,hexId,chars,hexes,lit,mul,true,low);
const id=solverSavedVariant(v,true);
let row=table.get(id);
if(!row){
row=solverSingleHitBounds(v,hexId,chars,hexes,lit,mul,screen);
table.set(id,row);
}
if(row.high<0)return true;
if(row.priority)ordered=false;
const best=gold?row.base:row.high;
upper+=best;gain=Math.max(gain,(gold?row.boost:row.gain)-best);
rows[count++]=row;
if(ci<SOLVER_ROUND_SIZE)first++;
}
if(upper+gain<need)return true;
if(!screen&&count>1){
const path=search.soloPath||(search.soloPath={rows:[]});
Object.assign(path,{combo,ordered,gold,need,threshold,low});
let i=0;
for(let slot=0;slot<combo.length;slot++)if(combo[slot].at>0)path.rows[slot]=rows[i++];
}
const solo=last<SOLVER_ROUND_SIZE,all=(1<<chars.length)-1;
let fin,room;
const match=(i,left,m1,m2,chip,total)=>{
if(i===count)return total>=need;
if(i===fin)return match(i+1,left,m1,m2,chip,total);
const row=rows[i],rest=count-i-(fin>i);
for(let r=0;r<2;r++){
if(r?rest===left:!left)continue;
for(let mask=r?m2:m1;mask;mask&=mask-1){
const bit=mask&-mask,p=row[31-Math.clz32(bit)];
if(!p||chip+p.weak>=room)continue;
if(match(i+1,r?left:left-1,r?m1:m1^bit,r?m2^bit:m2,chip+p.weak,total+(gold?p.floor:p.top)))return true;
}
}
return false;
};
for(fin=0;fin<count;fin++){
const row=rows[fin];
if((gold?row.boost:row.gain)<=threshold)continue;
for(let a=ordered?last%SOLVER_ROUND_SIZE:0;a<chars.length;a++){
const p=row[a],kill=p&&(gold?p.raise:p.most);
if(!(kill>threshold)||upper-(gold?row.base:row.high)+kill<need)continue;
room=low-p.head;
if(room<=0||gold&&kill<=hp-room)continue;
const other=ordered?(1<<a)-1:all^1<<a;
if(match(0,solo?first-1:first,solo?other:all,solo?0:other,0,kill))return false;
}
}
return true;
}
function solverMetalFirstTailRank(combo,targets,fource){
if(!(combo[combo.length-1].at>0)||combo.some(v=>v.at>0?isSolverNonDamageRemoval(v)&&!isMetalExecutionAction(v):v.id!==SKILL_ID.おうえん&&!FOURCE_EL[v.id]))return 2;
const basis=solverMapEntry(_solverDmgCache.search.metalTails,targets,()=>{
const field=buildSimInstances(targets),living=field.filter(t=>!isMetalHex(t.hex)),masks=[];
if(living.length<=2)for(let mask=1;mask<(1<<living.length);mask++)masks[mask]=living.filter((t,i)=>mask&(1<<i));
return{living,masks,metals:field.length-living.length,rows:new Map()};
});
const{living,masks,rows}=basis;
if(!living.length||living.length>2)return 2;
let start=0,executed=0;
while(start<combo.length&&executed<basis.metals){
const v=combo[start++];
if(isMetalExecutionAction(v))executed++;
else if(v.at>0)return 2;
}
if(executed!==basis.metals)return 2;
const slots=solverIndicesOf(combo,(v,i)=>i>=start&&v.at>0);
const ids=solverComboActionSignature(combo,true).split('\x1e'),full=(1<<living.length)-1,last=slots.length-1;
const allocations=buildSolverEggAssignments(combo);
const attacks=[],options=[],low=[0,0],high=[0,0],chip=[0,0];
let rank=0;
for(const{eggAssign}of allocations){
for(let j=0;j<slots.length;j++){
const ci=slots[j],boost=eggAssign&&eggAssign[ci]||1;
attacks[j]=solverMapEntry(rows,ids[ci]+'|'+boost+'|'+(fource||''),()=>solverMaskHits(combo,ci,ids,boost,fource,living,masks));
}
for(let first=0;first<living.length&&rank<2;first++)for(let k=living.length===1?last:0;k<=last&&rank<2;k++){
if(k<0)break;
let ways=1;
for(let i=0;i<=last;i++){options[i]=attacks[i][i<=k?full:full^(1<<first)];ways*=options[i].length;}
for(let order=0;order<ways&&rank<2;order++){
low.fill(0);high.fill(0);chip.fill(0);
let rating=2,pick=order;
for(let i=0;i<=last&&rating;i++){
const choices=options[i],hit=choices.length===1?choices[0]:choices[pick&1];
if(choices.length>1)pick>>=1;
for(let t=0;t<living.length;t++){
const end=t===first?k:last,m=living[t],d=hit.damage[t];
if(i>end)continue;
if(d){low[t]+=d.min;high[t]+=d.max;chip[t]+=d.chip;}
if(i<end){if(chip[t]>=m.hpLow){rating=0;break;}continue;}
if(!(hit.can>>t&1)||high[t]<m.hpLow){rating=0;break;}
if(low[t]<m.hp||SolverActionGate.hitRejectReason(m,d.min)){
if(i!==last||rating===1){rating=0;break;}
rating=1;
}
}
}
if(rating>rank)rank=rating;
}
}
if(rank===2)break;
}
return rank;
}
const solverBatTables=solverFast&&new Map(),solverBatFeasible=solverFast&&new WeakMap(),solverBatReach=solverFast&&new Map();
const solverBatElementsByHex=solverFast&&new Map(),solverFieldATBudgets=solverFast&&new WeakMap();
const solverBatFields=solverFast&&new WeakMap();
const solverATTables=solverFast&&new Map();
function solverCachedATTable(costs,target,maxSlots){
const key=costs.join(',');
let table=solverATTables.get(key);
if(!table)table=solverATTable(costs,target,maxSlots);
else if(table.target<target||table.maxSlots<maxSlots)table=solverATTable(costs,Math.max(target,table.target),Math.max(maxSlots,table.maxSlots));
solverCachePut(solverATTables,key,table,32);
return table;
}
function solverSingleRemovalBasis(variants,hexId,chars,bat,depths,make){
const key=JSON.stringify([hexId,chars&&bat,chars&&depths,chars&&chars.map(c=>[c.job,c.stats])]);
return solverMapEntry(solverMapEntry(_solverSingleRemovalBasis,variants),key,make);
}
function solverSearchCapped(stop){if(stop)_solverSearchIncomplete=_solverSearchLimited=true;return stop;}
function solverPartyBounds(search,target,depth,opts,party){
if(party&&depth===SOLVER_MAX_ACTIONS-1){
const bounds=[];
solverPartyCannotClear(search.variants,party,1,null,bounds);
const width=target+1,span=width*(depth+1);
for(const b of bounds){
const upper=b.upper=new Int32Array((search.late+1)*span);
b.span=span;b.width=width;
for(let i=search.late-1;i>=0;i--){
const base=i*span,cost=search.variants[i].at;
upper.copyWithin(base,base+span,base+2*span);
for(let n=1;n<=depth;n++)for(let k=base+n*width+cost,end=base+(n+1)*width;k<end;k++)
upper[k]=Math.max(upper[k],upper[k-width-cost]+b.values[i]);
}
}
opts={...opts,needs:opts.needs.concat(bounds)};
}
return opts;
}
function solverTailReplay(variants,late,sequence,before,removal,chips,needs){
const keyOf=i=>variants[i].at+(removal?'/'+removal.values[i]:'')+(chips&&chips.last?'/'+chips.values[i]:'')+(needs?':'+needs.map(c=>c.values[i]).join():''),left=new Map(),replay=new Map();
for(let k=late;k<variants.length;k++){const i=sequence?sequence[k]:k;if(before&&before[i])continue;const key=keyOf(i);left.set(key,(left.get(key)||0)+1);}
return{left,replay,keyOf};
}
const solverCaps=solverFast&&{
metal:SOLVER_METAL_PAD_CAP===Infinity?null:n=>solverSearchCapped(n>=SOLVER_METAL_PAD_CAP),
mercy:SOLVER_MERCY_RECOVER_CAP===Infinity?null:()=>{let n=SOLVER_MERCY_RECOVER_CAP;return()=>solverSearchCapped(--n<0);},
finisher:SOLVER_FINISHER_TIER_CAP===Infinity?null:()=>{let n=SOLVER_FINISHER_TIER_CAP;return()=>solverSearchCapped(--n<0);},
combo:SOLVER_COMBO_RAW_CAP===Infinity&&SOLVER_COMBO_CAP===Infinity?null:useScreen=>{
const raw=[0,0];
return{count(lane){raw[lane]++;},full(sinks,lane){return solverSearchCapped(!useScreen&&sinks[lane].length>=SOLVER_COMBO_CAP||raw[lane]>=SOLVER_COMBO_RAW_CAP);}};
},
bounds:SOLVER_CONDITION_BOUNDS_FIND_LIMIT===Infinity&&SOLVER_CONDITION_BOUNDS_REPLAY_LIMIT===Infinity&&SOLVER_CONDITION_BOUNDS_REJECT_STREAK===Infinity?null:()=>{
let replays=0,rejects=0,slicing=false,remaining=SOLVER_CONDITION_BOUNDS_FIND_LIMIT;
return{
restart(){replays=rejects=0;remaining=SOLVER_CONDITION_BOUNDS_FIND_LIMIT;},
slicing(){slicing=true;},
replay(){return replays++>=SOLVER_CONDITION_BOUNDS_REPLAY_LIMIT;},
reject(point){if(point){rejects=0;return false;}return!slicing&&++rejects>SOLVER_CONDITION_BOUNDS_REJECT_STREAK;},
spent(){return--remaining<0;},
canDefer(bounds){return replays+2*bounds.reduce((n,b)=>n+b.hi-b.lo+1,0)<=SOLVER_CONDITION_BOUNDS_REPLAY_LIMIT;}
};
}
};
function solverPermutationPrefix(combo,slots,cur,chars,pri,frontiers,blocked,field){
const locks=chars&&combo.map(getSkillClassLock),track=chars&&locks.some(Boolean)&&chars.some(c=>c.job!==12),lockAt=track&&locks.slice(),priAt=track&&pri.slice();
const fronts=track&&[[0]],seen=track&&new Set(),jobs=track&&chars.map(c=>c.job);
const independent=track&&!jobs.includes(12),words=track&&frontiers&&combo.map((_,i)=>String.fromCharCode((locks[i]?1+locks[i].reduce((mask,job)=>mask|1<<job,0):0)*4+pri[i])),trail=words&&words.slice(),paths=words&&[];
const blockPath=blocked&&[blocked],blockKeys=blocked&&combo.map(v=>solverBlockForm(v).key);
const actors=field&&field.actors;
if(!actors&&!track&&!blocked)return null;
return alive=>{
const chosen=cur.length-1,start=chosen>=0?slots[chosen]:0;
for(let p=start,end=cur.length<slots.length?slots[cur.length]:combo.length;p<end;p++){
const source=p===start&&chosen>=0?cur[chosen]:p;
if(actors&&field.shift>=0){
const old=field.shift;
if(p===old)continue;
const q=p-(p>old),startMask=1<<field.full,slot=q<field.fixed?q-solverRoundStart(q):actors[old].length-1;
const moves=actors[source];
let after=alive&~startMask;
if(alive&startMask&&q!==old&&solverRoundStart(q)===solverRoundStart(old)&&actors[old][slot])
after|=solverStructureStep(startMask,q+1,actors[old][slot],!field.removed);
const moved=moves[q+1<field.fixed?q+1-solverRoundStart(q+1):moves.length-1];
if(q+2===combo.length){if(!moved||!(after&moved.ends))return;}
else{
alive=alive&startMask&&moves[slot]?moves[slot].step[field.full]&startMask:0;
if(after&&moved)alive|=solverStructureStep(after,q+2,moved,!field.removed);
if(!alive)return;
}
}else if(actors){
const moves=field.path[p]=actors[source],base=solverRoundStart(p);
const fixed=p<field.fixed||base+SOLVER_ROUND_SIZE<=combo.length&&!field.path[base].priority;
const move=moves[fixed?p-base:chars.length];
if(!move)return;
if(p+1===combo.length&&!field.last){if(!(move.ends&alive))return;}
else if(!(alive=solverStructureStep(alive,p+1,move,!field.removed,field,p>=field.fixed)))return;
if((p<field.mercy||p<field.stay)&&!(alive&=1<<field.full))return;
if(p+1===field.fixed)field.start=alive;
}
if(blocked){
const node=blockPath[p];
const known=node&&node.get(blockKeys[source]);
if(known===true)return;
blockPath[p+1]=known;
}
if(!track)continue;
if(p===start&&chosen>=0){lockAt[p]=locks[source];priAt[p]=pri[source];if(trail)trail[p]=words[source];}
const key=words&&(independent||p<SOLVER_ROUND_SIZE)&&(paths[p+1]=(p%SOLVER_ROUND_SIZE?paths[p]:'')+trail[p]);
let to=key&&frontiers.get(key);
if(!to){
to=[];
seen.clear();
for(const code of fronts[p])for(let i=0;i<jobs.length;i++){
let next=solverActorSlotOK(p,i,jobs[i],lockAt,priAt,code);
if(next<0)continue;
if((p+1)%SOLVER_ROUND_SIZE===0)next&=~63;
if(!seen.has(next)){seen.add(next);to.push(next);}
}
if(key)frontiers.set(key,to);
}
if(!to.length)return;
fronts[p+1]=to;
}
return alive;
};
}
function solverPermutationBounds(solo,source,pos,size,end,chip,total){
const row=solo.rows[source],last=pos+1===end;
const lo=solo.ordered?pos%SOLVER_ROUND_SIZE:0,hi=solo.ordered?Math.min(size,lo+1+Math.max(0,solverRoundStart(pos)+SOLVER_ROUND_SIZE-end)):size;
let low=Infinity,high=0;
for(let a=lo;a<hi;a++){
const x=row[a];
if(!x)continue;
if(last){
const kill=solo.gold?x.raise:x.most;
if(chip+x.head<solo.low&&kill>solo.threshold&&total+kill>=solo.need){low=0;break;}
}else{low=Math.min(low,x.weak);high=Math.max(high,solo.gold?x.floor:x.top);}
}
if(chip+low>=solo.low)return false;
solo.spent=chip+low;
solo.damage=total+high;
return true;
}
function solverPermutationRoute(field,v,alive,next,end){
const states=field.choices.get(v),move=states.route||solverStructureStep(states,v,field);
return next===end?move.ends&alive:solverStructureStep(alive,next,move,!field.removed);
}
function solverAssignmentReach(field,k,i,alive,n){
const move=field.path[k][i];
const reach=k+1===n&&!field.last?alive&move.ends:solverStructureStep(alive,k+1,move,!field.removed,field);
return k<field.stay?reach&1<<field.full:reach;
}
function solverAssignmentCut(last,n,fixed,lead){
if(!fixed||!Number.isInteger(last)||last<0)return n;
return lead?solverRoundStart(last)+SOLVER_ROUND_SIZE-1:last;
}
function solverAssignmentMemo(search,combo,sig,tensionMul,fourceEls,field,entry,score){
const{targets,chars}=search;
const n=combo.length,eggs=combo.some(solverEggSource),shared=tensionMul===1&&!eggs;
if(!shared&&!(n%SOLVER_ROUND_SIZE)&&!combo.some(_actionPri))return score;
let inputs,find,note;
return assign=>{
if(!inputs){
const segs=sig.split('\x1e'),pri=combo.map(v=>!!(v.priSwap||weaponMetaValue(v.equip,'pri')));
const fEls=getFourceEls(combo,fourceEls),lit=fEls&&fEls.length?fEls:null;
const actions=solverMapEntry(solverMapEntry(search.actorInputs||(search.actorInputs=new Map()),lit),shared),classes=combo.map((v,ci)=>solverMapEntry(actions,segs[ci],()=>{
const sk=lookupSkill(v.id),hexes=search.uniqueHexes||(search.uniqueHexes=buildSimInstances(targets,true).uniqueHexes),first=new Map();
const level=v.id===SKILL_ID.みのがす||!shared&&v.at>0&&solverEggDamageAction(v,sk);
return chars.map((c,i)=>solverMapEntry(first,JSON.stringify([v.at>0&&sk&&solverActionDamageOrders(v,sk,SolverActionGate.hits(v),c,hexes,5,lit),level?actorLv(chars,null,i):0,v.at>0&&hexes.map(hex=>solverKillerFormOK(v,hex,c&&c.stats))]),()=>i));
})),whole=new Map(),codes=[];
inputs=assign=>{
let code=0;
for(let ci=0;ci<n;ci++)codes[ci]=code=code*(3*chars.length)+3*classes[ci][assign[ci]]+(pri[ci]?solverOutrunsLater(assign,ci)?1:2:0);
if(eggs)codes[n-1]=code+'|'+solverEggReachKey(combo,assign,chars);
return codes;
};
const memo=shared&&solverMapEntry(solverMapEntry(search.prefixFails||(search.prefixFails=new Map()),fourceEls),(field&&field.stay||0)+Number(combo[n-1].id===SKILL_ID.みのがす));
const spans=[],prefixes=[],lengths=[];
for(let ci=0,lead=false;shared&&ci<n-1;ci++){
lead=pri[ci]||ci%SOLVER_ROUND_SIZE!==0&&lead;
const len=spans[ci]=lead?Math.min(solverRoundStart(ci)+SOLVER_ROUND_SIZE,n):ci+1;
if(len<n&&!prefixes[len]){lengths.push(len);prefixes[len]=segs.slice(0,len).join('\x1e')+'\x1d';}
}
find=ids=>{for(const len of lengths){const hit=memo.get(prefixes[len]+ids[len-1]);if(hit)return hit;}return whole.get(ids[n-1])||null;};
note=(ids,L,kills)=>{
const len=spans[L];
if(len<n){const key=prefixes[len]+ids[len-1];if(!memo.has(key))memo.set(key,{last:L,kills:[...kills]});}
else whole.set(ids[n-1],{last:Number.isInteger(L)?L:Infinity,kills:[...kills]});
};
}
const ids=inputs(assign),known=find(ids);
if(known){
if(entry.kills)for(const i of known.kills)entry.kills.add(i);
entry.last=Math.max(entry.last,known.last);
return known.last;
}
return score(assign,ids,note);
};
}
function solverAssignmentField(combo,search,tensionMul,fourceEls,visit,metal,mixed,hasPriority){
if(!search.killTargets||!search.chars)return null;
const mercyAt=search.opening?-1:solverMercyIndex(combo,_solverGoldState.walk);
if(solverFieldMetal&&!mixed&&!(metal&&combo.length>SOLVER_ROUND_SIZE&&mercyAt>=0))return null;
let field,sum=0,eggs=0,attacks=0;
for(const v of combo){
if(v.id===SKILL_ID.ザラキーマ){attacks=0;break;}
sum+=v.at;
if(solverEggSource(v))eggs++;
if(v.at>0&&(!metal||!isMetalExecutionAction(v)))attacks++;
}
if(attacks<2&&!search.opening)return null;
const{chars,targets}=search,groups=solverStructureStep(targets,true),masks=groups.masks,full=masks.length-1,all=masks[full];
const lit=getFourceEls(combo,fourceEls),tables=solverMapEntry(search.routes||(search.routes=new Map()),lit);
const tier=eggs||1-tensionMul;
field=tables.get(tier);
if(!field){
const main=(1<<targets[0].count)-1;
field={full,targets:all,main,actors:[],path:[],moves:new Map(),hexes:buildSimInstances(targets,true).uniqueHexes};
tables.set(tier,field);
}
const trackHP=search.opening||_solverGoldState.mode==='kill'||_solverGoldState.walk.planType==='mercy_first';
field.last=search.opening||!visit&&combo.length>SOLVER_ROUND_SIZE&&trackHP?combo.length:0;
if(field.last){
field.gold=solverGoldFound();
if(!field.range){
const width=field.width=(search.opening?3:2)*all.length;
if(search.opening)field.lowOffset=2*all.length;
field.range=new Int32Array((SOLVER_MAX_ACTIONS+1)*(full+1)*width);
for(let i=0;i<all.length;i++){
field.range[full*width+2*i]=all[i].hp;
field.range[full*width+2*i+1]=all[i].hpLow;
if(search.opening)field.range[full*width+field.lowOffset+i]=all[i].hpLow;
}
}
if(!search.opening&&!field.estimate)field.estimate=field.range.slice();
}
field.removed=sum!==search.bat;
field.stay=!field.removed&&combo.length>SOLVER_ROUND_SIZE?SOLVER_ROUND_SIZE:0;
field.fixed=!hasPriority?solverRoundStart(combo.length):0;
field.start=1<<full;
field.mercy=mercyAt;
field.shift=visit?field.mercy:-1;
for(let slot=0;slot<combo.length;slot++){
const v=combo[slot],key=solverSavedVariant(v,true);
let moves=field.moves.get(key);
if(!moves){
const sk=lookupSkill(v.id),hits=SolverActionGate.hits(v),lock=getSkillClassLock(v),mercy=v.id===SKILL_ID.みのがす;
const info={sk,tgt:SolverActionGate.targetKind(sk),random:isSolverRandomTargetSkill(sk)};
if(solverFieldMetal){info.execute=isMetalExecutionAction(v);info.metalAction=isMetalActionSkill(v);}
const block=solverBlockRuleEnabled()&&!solverActionAntiBlock(v,sk),boost=v.at>0&&solverEggDamageAction(v,sk)?eggs||+(tensionMul>1):0;
const joint=!search.opening&&{step:new Uint32Array(full+1),ends:0},same=new Map(),mainFirst=mercy&&solverMercyCanRemove(all[0],maxCharLv(chars));
moves=[];
for(let a=0;a<chars.length;a++){
const c=chars[a];
if(lock&&c.job!==12&&!lock.includes(c.job))continue;
const lv=boost||mercy?actorLv(chars,null,a):0,input=lv+'|'+(v.at>0?solverDamageKey(sk,c.stats,v.equip):'');
const known=same.get(input);
if(known){moves[a]=known;continue;}
const move=moves[a]={step:new Uint32Array(full+1),ends:0};
same.set(input,move);
if(info.execute){
for(let m=1;m<=full;m++){
const pick=SolverActionGate.targets(masks[m],v,info,true);
if(pick.reason)continue;
for(const group of pick.options||[pick.targets]){
const target=group[0];
if(!target.metal)continue;
const left=m&~(1<<all.indexOf(target));
if(left)move.step[m]|=1<<left;else move.ends|=1<<m;
}
}
}else if(mercy||!v.at){
let out=0;
if(mercy)for(let i=0;i<all.length;i++)if(solverMercyCanRemove(all[i],lv))out|=1<<i;
for(let m=1;m<=full;m++){
if(mercy&&(!(m&out)||mainFirst&&(m&field.main)===field.main))continue;
if(m&~out)move.step[m]=1<<(m&~out);else move.ends|=1<<m;
}
}else{
const orders=solverActionDamageOrders(v,sk,hits,c,field.hexes,all.length,lit),states=[],bounds=new Map();
const purpose=(v.equip||sk.metal)&&!v.priSwap&&!weaponMetaValue(v.equip,'pri')&&{orders};
for(let m=1;m<=full;m++){
const pick=SolverActionGate.targets(masks[m],v,info,true),edges=states[m]=[];
if(pick.reason)continue;
for(const group of pick.options||[pick.targets])for(let on=orders[0].dmgF!==orders[0].dmg?1:0;on>=0;on--){
if(purpose&&!solverWeaponPurposeOK(v,sk,group,(sd,p,on)=>sd.orders[Math.min(p,sd.orders.length-1)][on?'dmgF':'dmg'],null,0,null,purpose,on))continue;
const damage=[];
let can=0,misses=0,valid=true;
for(let p=0;p<group.length;p++){
const t=group[p],i=all.indexOf(t),order=orders[Math.min(p,orders.length-1)],r=(on?order.dmgF:order.dmg)[t.hex];
if(block&&MONSTER_DB[t.hex].s[4]>0||r.max>0&&actionAtUnstable(v,r.min,r.max)){valid=false;break;}
if(!r.max)misses++;
let d=bounds.get(r);
if(!d){
d={min:r.max,kill:r.min,chip:r.max,head:hits>1&&r.hit?solverActionDamage(sk,t.hex,on?lit:null,r.hit,hits,1,99).head:0};
if(r.hit)for(let e=1;e<=boost;e++){
const w=solverActionDamage(sk,t.hex,on?lit:null,r.hit,hits,eggs?getTensionTier(e).mul:tensionMul,lv);
d.min=Math.max(d.min,w.max);d.kill=Math.max(d.kill,w.min);d.chip=Math.min(d.chip,w.max);d.head=Math.min(d.head,w.head);
}
bounds.set(r,d);
}
damage[i]=d;
can|=1<<i;
}
if(valid&&!SolverActionGate.atError(v,sk,group.length,misses)&&(v.aoeK===undefined||v.aoeK===group.length-misses))edges.push({damage,can,hit:can,random:info.random});
}
}
solverStructureStep(states,v,field,move);
if(trackHP)move.edges=states;
if(!joint)continue;
move.orders=orders;
if(trackHP){
if(!joint.edges)joint.edges=states.slice();
else for(let m=1;m<=full;m++)if(states[m].length)joint.edges[m]=joint.edges[m].concat(states[m]);
}
}
joint.ends|=move.ends;
for(let m=1;m<=full;m++)joint.step[m]|=move.step[m];
}
moves.priority=_actionPri(v);
if(joint)moves[chars.length]=joint;
field.moves.set(key,moves);
}
field.actors[slot]=moves;
}
return field;
}
function solverExcludedFinishers(combo,ends,fin,targets){
return new Set(ends?combo.filter((v,i)=>!(ends>>i&1)):targets&&groupTotal(targets)===1?combo.filter((v,i)=>{
if(!(v.at>0))return false;
const t=combo.slice();t[i]=combo[fin];t[fin]=v;
return!solverCandidateStructureOK(t,{targets});
}):[]);
}
function solverFinisherBounds(search,fin,chips,freeCI){
const{killTargets,chars,mercyLv}=search;
const dmgOf=v=>{
const sk=lookupSkill(v.id),hits=SolverActionGate.hits(v),plus1Eff=actionPlus1(sk,v.equip),out={};
for(const t of killTargets){
let mn=0,mx=0,pre=null;
for(const c of chars){
const r=calcSkillDamage(sk,c.stats,t.hex,null,plus1Eff,v.equip);
if(!r)continue;
if(r.min>mn)mn=r.min;
if(r.max>mx)mx=r.max;
if(r.pre)pre={min:Math.max(pre?pre.min:0,r.pre.min),max:Math.max(pre?pre.max:0,r.pre.max)};
}
out[t.hex]={min:mn*hits,max:mx*hits,hit:{min:mn,max:mx,pre,plus1Eff},hits};
}
return out;
};
const nG=killTargets.length,finSk=lookupSkill(fin.id),finD=dmgOf(fin),chipD=chips.map(dmgOf);
return tier=>{
const need=[],cap=[];
const feasible=killTargets.every((t,g)=>{
const m=MONSTER_DB[t.hex];
if(!m)return false;
const H=m.s[0],fd=finD[t.hex];
need[g]=Math.max(0,H-solverActionDamage(finSk,t.hex,null,fd.hit,fd.hits,tier.mul,mercyLv).min);
cap[g]=monHpMin(H)-1;
return!(need[g]>0&&(t.count||1)>1)&&!(need[g]>cap[g]);
});
if(!feasible)return null;
const baseMin=Array(nG).fill(0),baseMax=Array(nG).fill(0);
chips.forEach((c,ci)=>{
if(freeCI.includes(ci))return;
const g=c.tgtGroup,d=chipD[ci][killTargets[g].hex];
baseMin[g]+=d.min;baseMax[g]+=d.max;
});
return idxs=>{
const minS=baseMin.slice(),maxS=baseMax.slice();
freeCI.forEach((ci,k)=>{const g=idxs[k],d=chipD[ci][killTargets[g].hex];minS[g]+=d.min;maxS[g]+=d.max;});
return minS.every((v,g)=>!(v<need[g])&&!(maxS[g]>cap[g]));
};
};
}
function solverFinisherMemo(combo,search,slots){
const plans=search.finisherPlans||(search.finisherPlans=new Map());
return solverMapEntry(plans,solverComboFacts(combo,search.forms).sig,()=>planAFinisher(combo,search,slots));
}
function solverMercyReuse(assignmentSearch,key){
const ordinary=assignmentSearch.byTension.get(1),plain=ordinary&&ordinary.get(null),known=plain&&plain.get(key);
if(typeof known==='number'&&(known&16))return false;
return known&&known.best&&known.best.rating==='gold'&&known.best.battleProof&&solverMercyChipPrefixOK(known.best.battleProof.actionResults)?known.best:null;
}
function solverMercyRoute(field,trial,chars){
let alive=1<<field.full;
for(let p=0;p<trial.length;p++){
const moves=field.path[p]=field.moves.get(_solverVariantSegs.get(trial[p]).id);
const move=moves[p<field.fixed?p-solverRoundStart(p):chars.length];
if(!move){alive=0;break;}
alive=p+1===trial.length?alive&move.ends:solverStructureStep(alive,p+1,move,!field.removed);
if(!alive)break;
if(p+1===field.fixed)field.start=alive;
}
return!!alive;
}
function solverAssignmentFrontiers(search){
return search.frontiers||(search.frontiers=new Map());
}
function solverIndexedAssignment(combo,search,tensionMul,fourceEls,field,goldOnly){
const{forms,byTension}=search;
const results=solverMapEntry(solverMapEntry(byTension,tensionMul),fourceEls);
const sig=solverComboFacts(combo,forms,false).sig;
let row=results.get(sig);
if(row===undefined){
const gate={};
let last=-1,kills,pruned=!solverCandidateStructureOK(combo,{targets:search.targets,chars:search.chars},gate);
if(pruned){
last=gate.rejectLast;
if(gate.blockLast!==undefined){
const block=search.blocked||(search.blocked=[new Map(),new Map()]);
let node=block[+(combo[combo.length-1].id===SKILL_ID.みのがす)];
for(let ci=0;node!==true&&ci<gate.blockLast;ci++)node=solverMapEntry(node,solverBlockForm(combo[ci]).key);
if(node!==true)node.set(solverBlockForm(combo[gate.blockLast]).key,true);
}
}else{
last=solverGenericCounterpartKeys(combo,solverComboFacts(combo,forms),results,goldOnly);
pruned=last!==Infinity;
}
if(!pruned){
const result=searchSolverAssignments(search,combo,sig,tensionMul,fourceEls,null,field);
if(result.best||result.resume)row=result;
else{last=result.last;kills=result.kills;}
}
if(!row){
row=(Number.isFinite(last)?last+1:15)+(pruned?0:16);
let place=32;
if(kills)for(const i of kills){row+=(i+1)*place;place*=16;}
}
if(!field||!field.last||!goldOnly||typeof row!=='number'||Number.isFinite(last))results.set(sig,row);
}
if(typeof row==='number'){
if(raceMulKills&&raceMulKills.c===combo)for(let k=Math.floor(row/32);k;k=Math.floor(k/16))raceMulKills.k.add(k%16-1);
return null;
}
return row;
}
function solverKmcBenefits(check){
const benefits=new Map();
return action=>{
let value=benefits.get(action);
if(value===undefined)benefits.set(action,value=check(action));
return value;
};
}
function solverProofTag(kind,which){const g=_solverGoldState;let goldAt=0;if(g&&g.gold)goldAt=g.goldAt||(g.goldAt=g.below?'B':'A');return[kind,goldAt,+!!(g&&g.below),+!!(g&&g.orange),which].join('|');}
function solverPaused(){return!!solverProof&&Date.now()>solverProof.until&&(solverProof.pause=true);}
function solverProofAsk(work,tag,self,peek,carry){
const inbox=solverProof.inbox;
if(peek&&self&&!inbox.size)return true;
const{remote,key,combo,hist}=work;
let id=[remote.id,key,hist.length,tag].join('\x1e');
if(inbox.size&&tag[0]==='P'&&tag[2]!=='0'&&!inbox.has(id)){
const before=tag[0]+'|0'+tag.slice(3),older=id.slice(0,-tag.length)+before;
if(inbox.has(older)){tag=before;id=older;}
}
let got=inbox.get(id);
if(got){if(!peek)inbox.delete(id);}
else if(!solverProof.wanted.has(id)){
if(peek&&self&&got===undefined)return true;
const task=got===null?{id}:{id,ctx:remote.id,spec:remote.spec,key,combo,hist,tag,carry};
if(self&&got===undefined)got=solverProof.self(task);
else{if(got===undefined)inbox.set(id,null);solverProof.wanted.add(id);solverProof.need.push(task);}
}
if(got&&!peek){work.hist=hist.concat(tag);solverSearchFlags(got);}
return got;
}
function solverCarryOf(found){
const s=found.state;
if(!s||!s.raw||(s.accept&&s.accept!==solverMercyChipPrefixOK))return null;
return{combo:found.combo,raw:s.raw,tension:s.tension,fEls:s.fEls,mercy:!!s.accept};
}
function solverRootInSpace(v,space,i){return!!v&&v.at>0&&v.at<=space.target&&(!space.depths||space.depths.length>0)&&(!space.roots||space.roots[i]);}
function partitionSolverRoots(spec,state){
const{variants,sequence}=spec.order,roots=[];
const{remaining,required}=state.progress;
state.spaces=spec.spaces.map(space=>{
if(spec.kmc)space.cap=space.short?Infinity:space.key==='r1'?SOLVER_SHARD_CAP:SOLVER_SHARD_CAP_KMC_R2;
const{key,depths,cap,random}=space;
const group={key,byDepth:new Map(),late:new Map(),pairs:new Map(),extra:[],missing:new Set()};
const channel=(dest,depth,max,wait)=>{
const id=remaining.length;
if(wait)state.progress.open++;
remaining.push(max);required.push(wait);
state.routes.push({dest,depth,max});
return id;
};
space.channels={};space.limits={};
for(const depth of depths||[null]){
const max=space.limits[depth]=depth!==null&&depth<=space.short?Infinity:cap;
group.byDepth.set(depth,[]);
space.channels[depth]=[channel(group.byDepth,depth,max,true),channel(group.late,depth,max,!!random),channel(group.pairs,depth,max,false)];
}
if(!depths)space.extra=channel(group.extra,null,Infinity,false);
return group;
});
for(let k=0;k<(sequence||variants).length;k++){
const i=sequence?sequence[k]:k,v=variants[i];
let used=false;
for(let j=0;j<spec.spaces.length;j++)if(solverRootInSpace(v,spec.spaces[j],i)){
state.spaces[j].missing.add(i);
used=true;
}
if(used)roots.push(i);
}
return roots;
}
function solverKillAllReach(order,bat,round2Cost,canRound2,stage,walk){
const{variants,late}=order,search=buildSolverATSearch(order,bat,stage==='r1'||!canRound2?SOLVER_ROUND_SIZE:SOLVER_MAX_ACTIONS);
const spaces=solverRoundSpaces(bat,round2Cost,canRound2,stage,(key,target,round,min,max)=>{
const roots=variants.map(()=>false);
const depths=Array.from({length:max-min+1},(_,i)=>min+i).filter(depth=>{
let reachable=false;
for(let i=0;i<late;i++){
const rest=target-variants[i].at;
if(search.reachesDepth(i,rest,depth-1,depth-1,true))roots[i]=reachable=true;
}
return reachable;
});
return{key,target,depths,roots,short:depths[0]<=2?2:0,cap:SOLVER_SHARD_CAP};
});
const ranked=!_solverUseStats&&!solverFieldMetal&&stage==='r2'&&solverGoldFound()&&!_solverGoldState.below&&spaces.every(s=>s.depths.every(d=>d>=SOLVER_MAX_ACTIONS-1));
if(ranked)for(const s of spaces)s.cap=Infinity;
const pruning=_solverUseStats&&!canRound2&&!solverFieldMetal&&stage==='r1'&&spaces[0].depths.some(n=>n>2)
?solverWalkPruning(variants,walk,true,bat,ranked,{search,slots:SOLVER_ROUND_SIZE}):null;
return{bat,order,table:search.table,walk,ranked,pruning,...solverApplyBuildContext(),spaces};
}
function solverKmcTail(spec){
const state=_solverDmgCache.search,context=JSON.stringify([spec.bat,spec.T,spec.postAlive,spec.maxPostAlive,spec.round2Cost,spec.canRound2,spec.hexId,spec.tailShape.groupCounts,solverApplyBuildContext(),solverBlockRuleEnabled(),solverMultiPlayerEnabled(),DISPLAY_LANG]);
if(state.kmcTailContext!==context){
state.kmcTailContext=context;
state.kmcTailShape={...spec.tailShape,atLimits:{bat:spec.bat,slots:(spec.canRound2?SOLVER_MAX_ACTIONS:SOLVER_ROUND_SIZE)-2}};
}
return state.kmcTailShape;
}
function solverMercyLimits(options,round,target,slots){
const limits=options.depth&&options.mercyAT;
const priority=!!(limits&&!solverUseStatsEnabled()&&solverGoldFound()&&!_solverGoldState.below);
if(limits){
if(!limits[round]||limits[round].priority!==priority)limits[round]={bat:target,slots,priority};
limits.screen=options.depth>SOLVER_ROUND_SIZE&&limits.search;
}
return limits;
}
function solverShardBatch(chunks,space,depth,{combos,finishers,pairs,extra}){
const[main,late,paired]=space.channels[depth];
if(combos.length)chunks.push([main,combos]);
if(finishers.length)chunks.push([late,finishers]);
if(pairs.length)chunks.push([paired,pairs]);
if(extra&&extra.length)chunks.push([space.extra,extra]);
}
function buildSolverShardPayload(spec,roots){
return solverApplyBuildContext(spec,()=>{
const{kmc,table}=spec,chunks=[],search=solverMapEntry(_solverDmgCache.search.shards,spec,()=>{
const s=buildSolverATSearch(spec.order,spec.bat,table.maxSlots,table);
s.once=solverOnceMap(s.variants);
if(spec.pruning){
s.pruning=spec.pruning;
const targets=spec.walk.killTargets,hexId=targets[0].hex,f=spec.spaces[0].depths.includes(SOLVER_ROUND_SIZE-1)&&pickBestFource(hexId);
const chars=readCharStatsFromDom(),force=getFourceEls(f),panel={opening:true,killTargets:targets,targets,hexId,chars,fieldInfo:buildSimInstances(targets,true),tables:[],equips:new WeakMap()};
const rows=[new Map(),new Map(),new Map()],slots=[],pick=[],locks=[],pri=[];
let field,n;
const walk=(k,alive,used,state,egg,swap)=>{
if(k===n)return!swap||!swap.action.priSwap||solverWeaponPurposeOK(swap.action,null,[],null,pick,swap.ci);
for(let i=0;i<n;i++)if(!(used>>i&1))for(const form of slots[i]){
const{moves}=form,p=pri[k]=moves.priority;
if(form.swap&&swap||k&&p>pri[k-1]||form.egg&&!egg||egg&&k+1===n&&!form.egg||form.last&&k+1<n)continue;
locks[k]=form.lock;
for(let a=k&&p===pri[k-1]?pick[k-1]+1:0;a<chars.length;a++){
if(!moves[a]||!p&&chars.length-a<n-k)continue;
const next=solverActorSlotOK(k,a,chars[a].job,locks,pri,state);
if(next<0)continue;
const reach=solverStructureStep(alive,k+1,moves[a],false,field);
if(!reach)continue;
pick[k]=a;
if(form.swap)form.ci=k;
if(walk(k+1,reach,used|1<<i,next,egg&&!form.egg,form.swap?form:swap))return true;
}
}
return false;
};
s.screen=combo=>{
n=combo.length;
const bounds=panel.tables[SOLVER_ROUND_SIZE-n];
if(bounds){
let total=0,bonus=0;
for(let i=0;i<n;i++){
const c=bounds.get(combo[i]);
if(!c){total=Infinity;break;}
total+=c.upper;
if(c.extra>bonus)bonus=c.extra;
}
if(total+bonus<bounds.need)return false;
}
if(solverPartyCannotClear(combo,panel,1,n<SOLVER_ROUND_SIZE?force:null,true))return false;
for(const v of combo)if(isSolverNonDamageRemoval(v))return true;
pick.length=n;
for(let mode=0;mode<=(n===SOLVER_ROUND_SIZE?0:force?2:1);mode++){
const cache=rows[mode];
for(let i=0;i<n;i++){
const v=combo[i];
let row=cache.get(v);
if(!row){
row=[];
const forms=mode&&rows[0].get(v);
const choices=mode?forms:panel.equips.get(v);
for(const choice of choices){
const action=mode?choice.action:choice;
if(mode===2&&_actionPri(action))continue;
if(mode===1&&!solverEggDamageAction(action))continue;
const f=solverAssignmentField([action],panel,mode===1?getTensionTier(1).mul:1,mode===2?force:null);
row.push({moves:f.actors[0],action,lock:getSkillClassLock(action),egg:mode===1,swap:action.priSwap||action.id!==v.id,last:weaponMetaValue(action.equip,'wmul')});
cache.field=f;
}
if(mode===1)row.push(...forms);
cache.set(v,row);
}
slots[i]=row;
}
field=cache.field;
if(!field)continue;
field.last=n;
if(walk(0,field.start,0,0,mode===1,null))return true;
}
return false;
};
}else if(!kmc||spec.useStats)s.pruning=solverWalkPruning(s.variants,spec.walk,true,spec.bat,spec.ranked,spec.spaces.length===1&&spec.spaces[0].key==='r1'&&(!kmc||!spec.maxPostAlive)?{search:s,slots:table.maxSlots}:null);
return s;
});
for(const space of spec.spaces){
for(const root of roots){
if(!solverRootInSpace(search.variants[root],space,root))continue;
if(kmc)solverShardBatch(chunks,space,null,buildKmcRootSpace(spec,space,root,search));
else for(const depth of space.depths){
const combos=[],pairs=[],finish=depth===SOLVER_MAX_ACTIONS&&search.pruning.finish,cap=space.limits[depth];
walkSolverATCombos(search,space.target,depth,(combo,state,pair)=>{
if(search.screen&&depth>2&&!search.screen(combo))return;
const rank=finish&&finish(combo,space.target===spec.bat);
if(rank===Infinity)return;
const kept=combo.slice();
if(finish)kept.finishRank=rank;
(pair?pairs:combos).push(kept);
},(pair,held=0)=>pair&&depth<=SOLVER_ROUND_SIZE||solverSearchCapped((pair?pairs:combos).length+held>cap),root,search.pruning);
const k=combos.findIndex(c=>isSolverRandomTargetSkill(lookupSkill(c[c.length-1].id)));
solverShardBatch(chunks,space,depth,{combos,finishers:k<0?[]:combos.splice(k),pairs});
}
}
}
return{chunks,report:{roots,...solverSearchFlags()}};
});
}
function mergeSolverShardPayloads(state,progress){
for(const report of progress.reports){
if(report.incomplete)state.incomplete=true;
if(report.limited)state.limited=true;
for(const{missing}of state.spaces)for(const root of report.roots)missing.delete(root);
}
for(const[id,parts]of progress.parts){
const{dest,depth,max}=state.routes[id];
const out=Array.isArray(dest)?dest:solverMapEntry(dest,depth,()=>[]);
for(const chunk of parts){
const take=Math.min(max-out.length,chunk.length);
if(take<chunk.length)state.incomplete=state.limited=true;
for(let i=0;i<take;i++)out.push(chunk[i]);
}
}
if(!progress.open&&state.spaces.some(s=>s.missing.size))state.incomplete=state.limited=true;
const merged={incomplete:state.incomplete||state.spaces.some(s=>s.missing.size>0),limited:!!state.limited};
for(const{key,byDepth,late,pairs,extra}of state.spaces)merged[key]=[...byDepth.values(),...late.values(),extra,...pairs.values()].flat();
return merged;
}
function solverShardPlan(options,killAll,stage){
const{walk:{isMetal,T},_round2,prepared,deferKillAll}=options;
if(prepared&&Object.prototype.hasOwnProperty.call(prepared,_round2?'r2a':'r1'))return prepared;
if(killAll&&(isMetal||T<=1))return prepared;
if(!_round2&&_solverGoldState&&_solverGoldState.onlySecond)return{r1:[]};
const spec=solverRoundOptions(options,stage,!solverBlockRuleEnabled());
const progress={open:0,remaining:[],required:[],parts:new Map(),reports:[]};
const state={progress,routes:[],incomplete:false,limited:false},roots=partitionSolverRoots(spec,state);
if(deferKillAll&&roots.length&&!(spec.kmc&&!spec.fieldMetal&&!_round2&&(spec.spaces[0].short||roots.length===1))){
_solverGoldState.shards=state;
const kind=killAll?'killAll':'kmc';
window._solverNeedsKillAll={kind,stage,spec,roots,progress,grouped:!spec.kmc&&!!spec.spaces[0].short};
return false;
}
for(const root of roots)if(solverReceiveBatch(progress,buildSolverShardPayload(spec,[root])))break;
const merged=mergeSolverShardPayloads(state,progress);
solverSearchFlags(merged);
return merged;
}
function solverConditionTemplates(combo,assign,targets,pathSig,below,readRows,build){
const state=_solverDmgCache.search,templates=!pathSig&&(!solverFieldMetal||targets&&targets.some(g=>!isMetalHex(g.hex)))&&(state.statRows||(state.statRows=new WeakMap()));
const mixed=templates&&new Set(combo.map(v=>{const sk=v.at>0&&lookupSkill(v.id);return sk&&!sk.dmg?v.equip||solverDefaultEquip(sk):null;}).filter(Boolean)).size>1,rowKey=mixed?assign.join():'';
const cache=templates&&solverMapEntry(templates,combo);
let rows=cache&&cache.get(rowKey);
if(!rows){
rows=readRows((ci,stats,sk,fields,driver)=>fields.map(f=>f.join(':')).join(',')+(driver?':'+driver:stats.includes('atk')&&combo.length>SOLVER_ROUND_SIZE?':'+(combo[ci].equip||solverDefaultEquip(sk)):''));
if(cache)cache.set(rowKey,rows);
}
let signature=String(+below);
for(let i=0;i<rows.length;i++){const r=rows[i];signature+=(i?'|':'')+r.ci+':'+assign[r.ci]+':'+r.signature;}
return solverMapEntry(state.variables,signature,()=>{
const vars=build(rows);
if(vars.bonds)vars.bonds.key=vars.bonds.map(p=>'|'+p.i+','+p.j+','+p.d+','+Number(p.cap)).join('');
return vars;
});
}
function solverConditionPruned(combo,targets,hexId,bat,gate,state,goldOnly,below,total,fource,fEls){
if(state.tailRank===undefined&&solverFieldMetal&&isMetalHex(hexId)&&combo.some(v=>v.metalFirst))state.tailRank=solverMetalFirstTailRank(combo,targets,fEls);
if(state.tailRank<(goldOnly?2:1))return true;
let blocked=gate.priority;
const mercyAt=total!==1&&combo.length>SOLVER_ROUND_SIZE&&!(raceMulKills&&raceMulKills.c===combo)?solverMercyIndex(combo):-1;
if(mercyAt>=0){
const basis=solverMapEntry(_solverDmgCache.search.mercyFields,targets,()=>{
const field=buildSimInstances(targets);
return{field,survivors:field.filter(t=>!(t.death>0)),metal:solverFieldMetal&&field.some(t=>isMetalHex(t.hex))};
});
const{field,survivors,metal}=basis;
if(mercyAt<combo.length-1){
blocked=!survivors.length||survivors.length===1&&!solverCandidateStructureOK(combo,{targets:survivors,start:mercyAt+1,priority:!below},gate);
}else if(!metal&&
combo.every((v,i)=>i===mercyAt||v.id===SKILL_ID.おうえん||v===fource||v.at>0&&!isSolverNonDamageRemoval(v)&&SolverActionGate.targetKind(lookupSkill(v.id))==='S')){
const slots=solverIndicesOf(combo,v=>v.at>0),cost=bat-combo.reduce((sum,v)=>sum+v.at,0),full=(1<<slots.length)-1;
const ids=solverComboActionSignature(combo,true).split('\x1e'),eggs=combo.filter(solverEggSource).length,boost=eggs?getTensionTier(eggs).mul:1;
const mode=_solverGoldState&&_solverGoldState.mode,block=solverBlockRuleEnabled();
const bounds=solverMapEntry(basis.bounds||(basis.bounds=new Map()),JSON.stringify([below,boost,fEls,block]),()=>new WeakMap());
const rows=[],opening=[],spent=new Float64Array(full+1),reach=new Float64Array(full+1);
const onlyMain=mode==='main'&&targets[0].count===1&&!survivors.length;
const forceAt=onlyMain&&fource?combo.indexOf(fource):-1;
let firstHits=0,restricted=0,boosted=0,eggAt=-1;
if(onlyMain&&eggs)for(let i=0;i<mercyAt;i++)if(solverEggSource(combo[i]))eggAt=i;
for(const t of field){
const gi=t.groupIdx;
if(rows[gi])continue;
if(gi&&!firstHits)break;
const count=targets[gi].count||1,ways=rows[gi]=new Uint8Array(full+1);
ways[0]=+(t.death>0);
let allowed=0,open=0;
for(let k=0;k<slots.length;k++){
const ci=slots[k],v=combo[ci],bit=1<<k;
const group=solverMapEntry(bounds,v,()=>[]);
let d=group[gi];
if(d===undefined){
const sk=lookupSkill(v.id);
if(!solverMayHit(v,sk,t,gi,!block||solverActionAntiBlock(v,sk),1,count))d=null;
else{
const low=solverMinimumDamageBound(v,t.hex,null,fEls,!below),high=solverPaperDamageUpperBound(combo,t.hex,1,fEls,ids,ci).min;
const fin=eggs?solverPaperDamageUpperBound(combo,t.hex,boost,fEls,ids,ci).min:high;
d={low,high,fin,hits:SolverActionGate.hits(v),dynamic:count>1&&!!sk.aimGroup,opening:!sk.aimGroup||solverMayHit(v,sk,t,gi,true,count),killer:!SolverActionGate.hitRejectReason(t,fin)&&(gi!==0||solverKillerFormOK(v,t.hex,null))};
}
group[gi]=d;
}
if(!d)continue;
if(!gi&&forceAt>=0&&ci>forceAt&&solverEggCanBenefit(v,targets,null,1))boosted|=bit;
if(d.dynamic)restricted|=bit;
if(d.opening)open|=bit;
const killer=d.killer&&(gi||eggAt<0||solverEggCanReach(combo,eggAt,ci));
const before=allowed;
allowed|=bit;
for(let prev=before;;prev=(prev-1)&before){
const mask=prev|bit,hpLow=t.hpLow-spent[prev];
spent[mask]=spent[prev]+d.low.chip;reach[mask]=reach[prev]+d.high;
if(t.death>0&&spent[mask]<t.hpLow)ways[mask]=1;
if(killer&&(gi||forceAt<0||mask&boosted)&&hpLow>0&&reach[prev]+d.fin>=t.hp&&SolverActionGate.survivesBeforeHit(d.hits,d.low.head,hpLow)){
ways[mask]|=2;
if(!gi&&d.opening&&cost===solverRoundCost(combo,total,ci<SOLVER_ROUND_SIZE))firstHits|=bit;
}
if(!prev)break;
}
}
opening[gi]=open;
}
const failed=new Uint8Array(field.length*(full+1)*8);
const allocate=(t,rest,flags,first,groupRest,groupKills)=>{
const memo=!restricted||!t||t===field.length||field[t].groupIdx!==field[t-1].groupIdx;
if(restricted&&t&&memo){
const gi=field[t-1].groupIdx,group=targets[gi],count=group.count||1;
for(let bits=count>1?(groupRest^rest)&restricted:0;bits;bits&=bits-1){
const bit=bits&-bits,v=combo[slots[31-Math.clz32(bit)]];
let alive=count;
for(let killed=groupKills&(bit-1);killed;killed&=killed-1)alive--;
if(!solverMayHit(v,lookupSkill(v.id),group,gi,true,alive))return false;
}
groupRest=rest;groupKills=0;
}
if(t===field.length)return!rest&&(flags&1)&&SolverActionGate.mercyPhaseOK(mode,(flags&6)===6);
const key=(t*(full+1)+rest)*8+flags;
if(memo&&failed[key]===first)return false;
const gi=field[t].groupIdx,ways=rows[gi];
const closed=restricted?(first*2-1)&~opening[gi]:0;
for(let mask=rest;;mask=(mask-1)&rest){
const fate=mask&closed?0:ways[mask],next=rest^mask;
if(fate&1&&!(mask&first)&&allocate(t+1,next,flags|1|(gi?2:0),first,groupRest,groupKills))return true;
if(fate&2&&(mask&first?!gi&&mask<first*2:mask>=first*2)&&allocate(t+1,next,flags|(gi?4:0),first,groupRest,groupKills|(1<<(31-Math.clz32(mask)))))return true;
if(!mask||t===field.length-1)break;
}
if(memo)failed[key]=first;
return false;
};
blocked=true;
for(let bits=firstHits;bits;bits&=bits-1)if(allocate(0,full,0,bits&-bits,full,0)){blocked=false;break;}
}
}
if(blocked){
if(!below)state.priorityBlocked=true;
else if(goldOnly&&state.maybeOrange)state.below=true;
else state.tailRank=0;
return true;
}
return false;
}
function solverNeutralProofMemo(combo,single,neutralMemo){
if(single&&!solverFieldMetal&&combo.length>SOLVER_ROUND_SIZE&&_solverGoldState){
neutralMemo=_solverGoldState.singleMemo||(_solverGoldState.singleMemo={party:NEUTRAL_PARTY(),layouts:new Map()});
neutralMemo.once=solverOnceMap(combo);
const gold=solverGoldFound();
if(neutralMemo.gold!==gold){neutralMemo.gold=gold;neutralMemo.prefix=new Map();}
}
return neutralMemo;
}
function solverFailedLayouts(combo,single,acceptActions,hexId){
return solverGoldFound()&&!acceptActions&&single&&!(solverFieldMetal&&isMetalHex(hexId))&&_solverGoldState&&combo.every(v=>v.at>0&&!isSolverNonDamageRemoval(v)&&!v.priSwap&&!weaponMetaValue(v.equip,'pri')||v.id===SKILL_ID.おうえん)&&_solverGoldState.layouts;
}
function solverLayoutPrefix(state,combo,targets,layouts,reach,sure){
if(sure&&reach>=0&&reach<SOLVER_ROUND_SIZE&&reach<combo.length-1)state.shut=reach+1;
else if(reach>=SOLVER_ROUND_SIZE&&reach<combo.length-1&&!combo.some((v,ci)=>ci>=SOLVER_ROUND_SIZE&&v.id===SKILL_ID.おうえん)){
const cover=new Set();
for(const{assign,vars:known}of layouts.values()){
const vars=known||solverConditionVariables(combo,assign,targets),stats=combo.map((action,ci)=>solverConditionStatKeys(lookupSkill(action.id),false,combo,assign,ci));
let ok=true;
for(let ci=0;ok&&ci<=reach;ci++)for(const v of vars)if(solverVarReads(v,assign[ci],stats[ci])){
let top=0;
for(let cj=0;cj<=reach;cj++)if(solverVarReads(v,assign[cj],stats[cj]))top=Math.max(top,solverStatMin(v.key,combo[cj].equip,true));
if(v.floor!==top){ok=false;break;}
}
if(ok)cover.add(assign.slice(0,reach+1).map(a=>assign.indexOf(a)).join());
}
state.shut=reach+1;state.cover=cover;
}
}
function solverRequestConditionProof(entry,state,forOrder){
const slot=forOrder?'ordered':'shown',work=state.work,carry=state.carry,fresh=!!carry&&state.sent!==slot;
if(!state[slot]){
if(!carry&&work.self&&solverProof.sent){solverProof.deferred=true;return true;}
if(!(state[slot]=solverProofAsk(work,solverProofTag(forOrder?'O':'D',state.which),work.self&&(!carry||!solverProof.idle&&entry.combo.length<=SOLVER_ROUND_SIZE),false,fresh?carry:undefined))){if(fresh){state.sent=slot;solverProof.sent=true;}solverProof.settle=true;return true;}
}
entry.conditionProof=state[slot].proof;
if(state[slot].cleared){state.ordered=state.shown=state[slot];delete entry.conditionState;}
}
function solverTermMemo(t,sk,action,hex,hits,on,fEls,mul,n,keys,vars,stats,sumVar,share,wide){
const{at,read,damage,drops,depends,single,total}=t;
if(!sk){
const values=new Map();
t.at=x=>solverMapEntry(values,x,()=>at(x));
return;
}
const id=share&&(total||single>=0&&(sumVar||keys.length===1))&&JSON.stringify([sk.id,action.equip,hits,hex,on&&fEls,mul,depends.map(i=>[vars[i].key,vars[i].legal]),total&&keys.map(key=>stats[key]),n]);
const shared=id&&solverMapEntry(_solverDmgCache.search.terms,id,()=>({cache:new Map(),dips:{}}));
const sumKey=total&&depends.every(i=>!vars[i].keys&&keys.includes(vars[i].key)),tuple=depends.length>1&&!sumKey;
const cache=!tuple&&shared?shared.cache:new Map();
if(single<0){
const line=sumKey?cache:total&&shared?shared.cache:new Map();
t.at=value=>{
const known=line.get(value);
if(known!==undefined)return known;
const result=at.call(t,value);
if(!sumKey)line.set(value,result);
return result;
};
}
if(sk.dmg){
const rounded=shared?(shared.rounded||(shared.rounded=new Map())):new Map();
t.damage=stats=>{
const base=solverDamageInput(sk,stats),prior=rounded.get(base);
if(prior)return prior;
const result=damage(stats);
rounded.set(base,result);
return result;
};
}
t.read=(values,box,upper,key=0)=>{
if(single>=0){if(values)key=values[single];else if(box)key=upper?box[single].hi:box[single].lo;}
else if(sumKey)for(const i of depends)key+=values?values[i]:upper?box[i].hi:box[i].lo;
else if(tuple)key=depends.map(i=>values?values[i]:upper?box[i].hi:box[i].lo).join(',');
const known=cache.get(key);
if(known!==undefined)return known;
const result=read(values,box,upper,key);
cache.set(key,result);
return result;
};
let dips,w;
t.drops=part=>{
if(!dips){
w=t.span(wide());
if(shared){const key=w.lo+':'+w.hi;dips=shared.dips[key]||(shared.dips[key]={});}
else dips={};
}
return dips[part]||(dips[part]=drops.call(t,part,w));
};
}
function solverRegionMemo(vars,passes){
const weights=[],verdicts=new Map();
let space=1;
for(const v of vars){weights.push(space);space*=(v.ceiling||999)+1;}
const numeric=Number.isSafeInteger(space);
return{
compiled:new Map(),
check(list,values,replay){
let key;
if(numeric){key=0;for(let vi=0;vi<values.length;vi++)key+=values[vi]*weights[vi];}
else key=values.join(',');
const points=list.points||(list.points=new Map());
let point=points.get(key);
if(point===undefined){point=passes(values);points.set(key,point);}
if(!replay)return point;
if(!point)return null;
this.key=key;
return verdicts.get(key);
},
store(point,open){verdicts.set(this.key,point&&!open?true:point);},
release(){for(const[key,point]of verdicts)if(point)verdicts.set(key,true);}
};
}
function solverRegionCuts(){
return _solverDmgCache.search.cuts||(_solverDmgCache.search.cuts={lo:[],hi:[],stamp:[],serial:0});
}
function solverRegionFeasible(box,tables,constraints,contour,vars,tag,meets){
let layout=tables.layout;
if(!layout||layout.list.length!==constraints.length||constraints.some((c,i)=>layout.list[i]!==c)||box.some((b,i)=>b.lo<layout.axes[i].lo||b.hi>layout.axes[i].hi)){
const extra=[],slots=new Map();
for(const c of constraints)if(!c.any||c.implied)for(const x of(c.implied||c).expr){
const t=x.term,id=t.depends.join();
if(t.single<0&&t.total&&!slots.has(id)){slots.set(id,vars.length+extra.length);extra.push(t);}
t.slot=t.single>=0?t.single:t.total?slots.get(id):-1;
}
const axes=contour.slice();axes.push(...extra.map(t=>t.span(axes)));
const unary=axes.map(()=>[]),multi=axes.map(()=>[]),rows=[],first=axes.map(()=>Infinity);let broken=false;
for(const original of constraints){
const c=original.implied||original;
if(c.any||c.expr.some(x=>x.term.slot<0))continue;
const own=[...new Set(c.expr.map(x=>x.term.slot))];
if(!own.length){if(!meets(c,0))broken=true;continue;}
if(own.length===1){unary[own[0]].push(c);continue;}
for(const vi of own){multi[vi].push({k:rows.length,expr:c.expr.filter(x=>x.term.slot===vi)});for(const x of c.expr)if(x.term.slot===vi)first[vi]=Math.min(first[vi],x.t);}
rows.push({c,own,ge:c.op==='ge',sign:c.op==='ge'?-1:1});
}
const at=axes.map((v,vi)=>rows.map((r,k)=>multi[vi].findIndex(m=>m.k===k)));
const kinds=axes.map(()=>null),label=axes.map(()=>null);
axes.forEach((v,vi)=>{
if(!multi[vi].length&&unary[vi].every(c=>c.all||c.axis>=0&&c.limitAt!==undefined))return;
const shape=c=>c.expr.map(tag).join()+(c.op||'')+(c.op?c.rhs:''),amount=(expr,x)=>{let n=0;for(const y of expr)n+=y.sign*y.term.at(x)[y.part];return n;};
const sign=v.lo+':'+v.hi+'|'+unary[vi].map(shape).join(';')+'|'+multi[vi].map(shape).join(';'),table=tables.get(sign);
if(table){kinds[vi]=table.list;label[vi]=table.label;return;}
const seen=new Map(),list=[],lo=v.lo,size=multi[vi].length;
label[vi]=new Int32Array(v.hi-lo+1).fill(-1);
let last=null,k=-1;
for(let x=lo;x<=v.hi;x++){
if(!unary[vi].every(c=>meets(c,amount(c.expr,x))))continue;
const vec=multi[vi].map(m=>amount(m.expr,x));
let same=!!last;
for(let j=0;j<size&&same;j++)same=vec[j]===last[j];
if(!same){
const id=vec.join();
k=seen.get(id);
if(k===undefined){seen.set(id,k=list.length);list.push(vec);}
last=vec;
}
label[vi][x-lo]=k;
}
kinds[vi]=list;
tables.set(sign,{list,label:label[vi]});
});
const live=rows.map(()=>true);
const covers=(a,b)=>rows[b].sign*rows[b].c.rhs<=rows[a].sign*rows[a].c.rhs&&[...new Set([...rows[a].own,...rows[b].own])].every(vi=>{
const i=at[vi][a],j=at[vi][b];
return kinds[vi].every(vec=>(i<0?0:rows[a].sign*vec[i])<=(j<0?0:rows[b].sign*vec[j]));
});
rows.forEach((r,a)=>{live[a]=!rows.some((q,b)=>b!==a&&live[b]&&covers(a,b));});
const used=axes.map((v,vi)=>vi).filter(vi=>multi[vi].some(m=>live[m.k])).sort(solverOrder.axis(first)),bit=axes.map(()=>0);
used.forEach((vi,i)=>bit[vi]=1<<i);
const span=1<<used.length,cover=rows.map(r=>r.own.reduce((m,vi)=>m|bit[vi],0)),size=vi=>Math.max(2,kinds[vi].length),cost=new Float64Array(span);
for(let mask=1;mask<span;mask++){
const sets=new Map();
rows.forEach((r,k)=>{
if(!live[k]||!(cover[k]&mask)||!(cover[k]&~mask))return;
const items=r.c.expr.filter(x=>bit[x.term.slot]&mask),id=items.map(tag).sort().join();
const q=solverMapEntry(sets,id,()=>({set:items.reduce((m,x)=>m|bit[x.term.slot],0),ge:false,le:false}));
q[r.ge?'ge':'le']=true;
});
let joint=0,all=0,top=-1,pivot=null;
const reach=q=>used.reduce((n,vi)=>bit[vi]&q.set?n+size(vi):n,0);
for(const q of sets.values()){
all|=q.set;
if(q.ge===q.le)continue;
const n=reach(q);
if(n>top){top=n;pivot=q;}
}
for(const q of sets.values())if(q!==pivot)joint+=Math.log(reach(q));
cost[mask]=Math.min(joint,used.reduce((n,vi)=>bit[vi]&all?n+Math.log(size(vi)):n,0));
}
const worst=new Float64Array(span).fill(Infinity),total=new Float64Array(span).fill(Infinity),pick=new Int32Array(span).fill(-1);
worst[0]=0;total[0]=0;
for(let mask=0;mask<span;mask++)if(worst[mask]<Infinity)for(const vi of used){
if(bit[vi]&mask)continue;
const next=mask|bit[vi],w=Math.max(worst[mask],cost[next]),t=total[mask]+cost[next];
if(w<worst[next]||w===worst[next]&&t<total[next]){worst[next]=w;total[next]=t;pick[next]=vi;}
}
const order=[];
for(let mask=span-1;mask;mask^=bit[pick[mask]])order.unshift(pick[mask]);
const stage=axes.map(()=>-1);
order.forEach((vi,s)=>stage[vi]=s);
const from=rows.map(r=>Math.min(...r.own.map(vi=>stage[vi]))),to=rows.map(r=>Math.max(...r.own.map(vi=>stage[vi])));
let prior=null;
const stages=order.map((vi,s)=>{
const groups=[],ids=new Map(),of=new Map(),closing=[];
rows.forEach((r,k)=>{
if(!live[k]||from[k]>s||to[k]<s)return;
const parent=from[k]<s?prior.get(k):-1;
if(to[k]===s){closing.push({r,parent,pos:at[vi][k]});return;}
const picked=r.c.expr.filter(x=>stage[x.term.slot]<=s),id=picked.map(tag).sort().join();
let g=ids.get(id);
if(g===undefined){ids.set(id,g=groups.length);groups.push({parent,pos:at[vi][k],ge:[],le:[]});}
groups[g][r.ge?'ge':'le'].push(k);of.set(k,g);
});
prior=of;
return{vi,groups,closing};
});
tables.layout=layout={contour,extra,axes,list:constraints.slice(),broken,live,multi,rows,at,kinds,label,stage,stages,memo:new Map(),seen:new Map(),points:[]};
}
if(layout.broken)return false;
if(layout.extra.length)box=box.concat(layout.extra.map(t=>t.span(box)));
const known=box.map(b=>b.lo+','+b.hi).join(),answer=layout.seen.get(known);
if(answer!==undefined)return answer;
for(const point of layout.points)if(point.every((x,i)=>!layout.kinds[i]||x>=box[i].lo&&x<=box[i].hi))return true;
const{multi,rows,at,kinds,label,stage,stages,memo}=layout,span=[],result=(()=>{
for(let vi=0;vi<box.length;vi++){
if(!kinds[vi])continue;
const b=box[vi],key=vi+':'+b.lo+':'+b.hi;
let hit=memo.get(key);
if(!hit){
const marks=new Uint8Array(kinds[vi].length),list=[],xs=[],lo=layout.axes[vi].lo;
for(let x=b.lo;x<=b.hi;x++){const k=label[vi][x-lo];if(k>=0&&!marks[k]){marks[k]=1;list.push(kinds[vi][k]);xs.push(x);}}
const size=multi[vi].length,min=new Array(size).fill(Infinity),max=new Array(size).fill(-Infinity),dir=new Array(size).fill(1),down=new Array(size).fill(true);
for(let c=0;c<list.length;c++)for(let j=0;j<size;j++){
const now=list[c][j];
if(now<min[j])min[j]=now;
if(now>max[j])max[j]=now;
if(c&&now<list[c-1][j])dir[j]=0;
if(c&&now>list[c-1][j])down[j]=false;
}
for(let j=0;j<size;j++)if(!dir[j]&&down[j])dir[j]=-1;
hit={list,xs,dir,min,max};
memo.set(key,hit);
}
if(!hit.list.length)return false;
span[vi]=hit;
}
const rest=(k,s,side)=>{let n=0;for(const vi of rows[k].own)if(stage[vi]>s)n+=span[vi][side][at[vi][k]];return n;};
const plan=stages.map(({vi,groups,closing},s)=>{
const low=[],high=[];
groups.forEach((q,g)=>{
low[g]=-Infinity;high[g]=Infinity;
for(const k of q.ge)low[g]=Math.max(low[g],rows[k].c.rhs-rest(k,s,'max'));
for(const k of q.le)high[g]=Math.min(high[g],rows[k].c.rhs-rest(k,s,'min'));
});
return{low,high,pool:span[vi].list,dir:span[vi].dir,ordered:!span[vi].dir.includes(0),endPos:closing.map(z=>z.pos),endGe:closing.map(z=>z.r.ge),endRhs:closing.map(z=>z.r.c.rhs),endBase:new Array(closing.length),pos:groups.map(q=>q.pos),base:new Array(groups.length),vals:new Array(groups.length+2)};
});
let c1,c2;
const cut=(pool,way,j,need,atLeast)=>{
if(!way)return;
const lower=atLeast===(way>0);
let lo=c1,hi=c2+1;
while(lo<hi){const mid=(lo+hi)>>1;if((atLeast?pool[mid][j]>=need:pool[mid][j]<=need)===lower)hi=mid;else lo=mid+1;}
if(lower)c1=lo;else c2=lo-1;
};
const point=box.map(b=>b.lo),path=[];
for(let vi=0;vi<box.length;vi++)if(span[vi])point[vi]=span[vi].xs[0];
let fuel=SOLVER_CONDITION_BOUNDS_DIVE;
const reads=stages.map(({groups,closing})=>[...new Set(groups.concat(closing).map(q=>q.parent).filter(p=>p>=0))]),ways=reads.map((list,s)=>list.map(p=>{const q=stages[s-1].groups[p];return q.ge.length?q.le.length?0:1:-1;})),back=[],prev=[];
let V=[],n=1,hit=-1;
for(let s=0;s<stages.length&&hit<0&&fuel>=0;s++){
const list=reads[s],w=list.length,next=reads[s+1],nw=next?next.length:0,way=ways[s+1],NV=next&&[],NF=next&&[],NC=next&&[],sided=[];
for(let j=0;j<nw;j++)if(way[j])sided.push(j);
const d=sided.length,plain=d===nw&&d<=2,end=d?sided[d-1]:-1;
let lo=0,hi=0,index;
if(plain&&d===2){
const q=stages[s].groups[next[0]],k=(q.ge.length?q.ge:q.le)[0];
for(const vi of rows[k].own)if(stage[vi]<=s){const j=at[vi][k];lo+=span[vi].min[j];hi+=span[vi].max[j];}
if(hi-lo<=16384){
index=layout.index;
if(!index||index.length<=hi-lo)layout.index=index=new Int32Array(hi-lo+1);
else index.fill(0,0,hi-lo+1);
}
}
const pick=!index&&(!plain||d===2)?new Map():null;
const{groups,closing}=stages[s],{low,high,pool,dir,ordered,endPos,endGe,endRhs,endBase,pos,base,vals}=plan[s],G=groups.length,Z=closing.length;
outer:for(let i=0;i<n&&hit<0&&fuel>=0;i++){
for(let j=0;j<w;j++)prev[list[j]]=V[i*w+j];
c1=0;c2=pool.length-1;
for(let i=0;i<Z;i++){
endBase[i]=closing[i].parent<0?0:prev[closing[i].parent];
cut(pool,dir[endPos[i]],endPos[i],endRhs[i]-endBase[i],endGe[i]);
}
for(let g=0;g<G;g++){
base[g]=groups[g].parent<0?0:prev[groups[g].parent];
if(pos[g]<0){if(base[g]<low[g]||base[g]>high[g])continue outer;continue;}
if(low[g]>-Infinity)cut(pool,dir[pos[g]],pos[g],low[g]-base[g],true);
if(high[g]<Infinity)cut(pool,dir[pos[g]],pos[g],high[g]-base[g],false);
}
for(let ci=c1;ci<=c2;ci++){
const vec=pool[ci];
let ok=true;
if(!ordered)for(let i=0;i<Z;i++){const v=endBase[i]+vec[endPos[i]];if(endGe[i]?v<endRhs[i]:v>endRhs[i]){ok=false;break;}}
if(!ok)continue;
for(let g=0;g<G;g++){const v=base[g]+(pos[g]<0?0:vec[pos[g]]);if(!ordered&&(v<low[g]||v>high[g])){ok=false;break;}vals[g]=v;}
if(!ok)continue;
if(!next){path[s]=ci;hit=i;break;}
let key=0;
if(plain){if(d===2)key=vals[next[0]]-lo;}
else if(nw-(d?1:0)===1)key=vals[next[end===0?1:0]];
else{key='';for(let j=0;j<nw;j++)if(j!==end)key+=vals[next[j]]+',';}
const at=index?index[key]-1:pick?pick.get(key):NF.length?0:undefined;
if(at===undefined||at<0){
if(--fuel<0)break;
if(index)index[key]=NF.length+1;else if(pick)pick.set(key,NF.length);
for(let j=0;j<nw;j++)NV.push(vals[next[j]]);
NF.push(i);NC.push(ci);
}
else if(d&&way[end]*vals[next[end]]>way[end]*NV[at*nw+end]){NV[at*nw+end]=vals[next[end]];NF[at]=i;NC[at]=ci;}
}
}
if(!next||fuel<0)break;
const m=NF.length;
if(!m)return false;
if(d<=1||m===1){back.push({PF:NF,PC:NC});V=NV;n=m;continue;}
const keys=plain?null:[],order=[],kept=d>2?[]:null,PF=[],PC=[];V=[];
if(index&&hi-lo<=m*8){
for(let k=0;k<=hi-lo;k++){const v=index[way[0]>0?hi-lo-k:k];if(v)order.push(v-1);}
}else{
for(let k=0;k<m;k++){if(!plain){let key='';for(let j=0;j<nw;j++)if(!way[j])key+=NV[k*nw+j]+',';keys.push(key);}order.push(k);}
order.sort((x,y)=>{if(!plain&&keys[x]!==keys[y])return keys[x]<keys[y]?-1:1;for(const j of sided)if(NV[x*nw+j]!==NV[y*nw+j])return way[j]*(NV[y*nw+j]-NV[x*nw+j]);return 0;});
}
let top=-Infinity,key;
for(const k of order){
if(!plain&&key!==keys[k]){key=keys[k];if(kept)kept.length=0;else top=-Infinity;}
if(d===2){const tail=way[end]*NV[k*nw+end];if(top>=tail)continue;top=tail;}
else{
let beaten=false;
for(const y of kept){let j=0;while(j<d&&way[sided[j]]*NV[y*nw+sided[j]]>=way[sided[j]]*NV[k*nw+sided[j]])j++;if(j===d){beaten=true;break;}}
if(beaten)continue;
kept.push(k);
}
for(let j=0;j<nw;j++)V.push(NV[k*nw+j]);
PF.push(NF[k]);PC.push(NC[k]);
}
back.push({PF,PC});n=PF.length;
}
if(stages.length&&hit<0&&fuel>=0)return false;
for(let s=stages.length-2,i=hit;s>=0&&fuel>=0;s--){path[s]=back[s].PC[i];i=back[s].PF[i];}
if(fuel<0){
V=null;back.length=0;
const live=rows.map((r,k)=>k).filter(k=>layout.live[k]);
const holds=pick=>live.every(k=>{let n=0;for(const vi of rows[k].own)n+=span[vi].list[pick[stage[vi]]][at[vi][k]];return rows[k].ge?n>=rows[k].c.rhs:n<=rows[k].c.rhs;});
const take=pick=>{pick.forEach((x,s)=>path[s]=x);return true;},hullOf=new Map();
const search=(lo,hi)=>{
for(const k of live){
let n=0;
for(const vi of rows[k].own){
const s=stage[vi],list=span[vi].list,i=at[vi][k],d=span[vi].dir[i],up=rows[k].ge;
let b=list[d&&(d>0)===up?hi[s]:lo[s]][i];
if(!d)for(let x=lo[s]+1;x<=hi[s];x++)b=up?Math.max(b,list[x][i]):Math.min(b,list[x][i]);
n+=b;
}
if(rows[k].ge?n<rows[k].c.rhs:n>rows[k].c.rhs)return false;
}
if(holds(lo))return take(lo);
if(holds(hi))return take(hi);
for(const a of live)for(const b of live){
if(b<=a||!rows[a].own.some(vi=>rows[b].own.includes(vi)))continue;
const sa=rows[a].ge?1:-1,sb=rows[b].ge?1:-1,hulls=[],steps=[[1,0],[0,1]];
for(const vi of new Set(rows[a].own.concat(rows[b].own))){
const s=stage[vi],key=vi+','+a+','+b+','+lo[s]+','+hi[s];
let top=hullOf.get(key);
if(!top){
const list=span[vi].list,i=at[vi][a],j=at[vi][b],da=i<0?0:sa*span[vi].dir[i],db=j<0?0:sb*span[vi].dir[j],pts=[],cell=x=>[i<0?0:sa*list[x][i],j<0?0:sb*list[x][j],x];
if(da&&db&&da!==db)for(let t=0;t<=hi[s]-lo[s];t++)pts.push(cell(da>0?hi[s]-t:lo[s]+t));
else if((da||i<0)&&(db||j<0))pts.push(cell((da||db)>0?hi[s]:lo[s]));
else{for(let x=lo[s];x<=hi[s];x++)pts.push(cell(x));pts.sort((u,w)=>w[0]-u[0]||w[1]-u[1]);}
top=[];
let high=-Infinity;
for(const pt of pts){
if(pt[1]<=high)continue;
high=pt[1];
while(top.length>1){const[x1,y1]=top[top.length-2],[x2,y2]=top[top.length-1];if((x2-x1)*(pt[1]-y2)<=(y2-y1)*(pt[0]-x2))top.pop();else break;}
top.push(pt);
}
hullOf.set(key,top);
}
for(let t=1;t<top.length;t++)steps.push([top[t][1]-top[t-1][1],top[t-1][0]-top[t][0]]);
hulls.push([s,top]);
}
for(const[q,p]of steps){
let n=0;const picks=[lo.slice(),hi.slice()],ties=[];
for(const[s,top]of hulls){
let best=-Infinity,all=[];
for(const pt of top){const v=q*pt[0]+p*pt[1];if(v>best){best=v;all=[pt[2]];}else if(v===best)all.push(pt[2]);}
n+=best;for(const pick of picks)pick[s]=all[0];if(all.length>1)ties.push([s,all]);
}
if(n<q*sa*rows[a].c.rhs+p*sb*rows[b].c.rhs)return false;
for(const pick of picks){
if(holds(pick))return take(pick);
for(const[s,all]of ties){const keep=pick[s];for(const x of all){pick[s]=x;if(holds(pick))return take(pick);}pick[s]=keep;}
}
}
}
let s=-1,w=0;
for(let t=0;t<lo.length;t++)if(hi[t]-lo[t]>w){w=hi[t]-lo[t];s=t;}
if(s<0)return false;
const m=(lo[s]+hi[s])>>1,left=hi.slice(),right=lo.slice();
left[s]=m;right[s]=m+1;
return search(lo,left)||search(right,hi);
};
if(!search(stages.map(()=>0),stages.map(({vi})=>span[vi].list.length-1)))return false;
}
stages.forEach(({vi},s)=>{point[vi]=span[vi].xs[path[s]];});
if(layout.points.push(point)>64)layout.points.shift();
return true;
})();
layout.seen.set(known,result);
return result;
}
function solverReleaseComplete(combo,skills,instances,fource,hexId){
let left=instances.length;
for(let i=0;i<combo.length-1;i++){
const v=combo[i];
if(solverEggSource(v)||v===fource)continue;
if(!(v.at>0)||skills[i].target!=='S'||isSolverNonDamageRemoval(v)||!actionAtUnstable(v,0,0)){left=-1;break;}
if(solverMinimumDamageBound(v,hexId,null,null,false).chip>=instances[0].hpLow)left--;
}
return left===1;
}
function solverPreviousProof(state,goldOnly,below){
if(state.raw)return!goldOnly||state.raw.rating==='gold'?state.raw:null;
if(!below&&state.priorityBlocked||state.tailRank===0||state.done&&(!goldOnly?!state.maybeOrange:state.below||!below||state.fixed))return null;
}
function solverLayoutGroups(combo,neutral,hasEgg,live){
const scanned=new Set(),skillStats=combo.map(action=>solverConditionStatKeys(lookupSkill(action.id))),links=[];
for(let j=SOLVER_ROUND_SIZE;j<combo.length;j++)for(let i=0;i<SOLVER_ROUND_SIZE;i++){
if((live&(1<<i|1<<j))&&skillStats[i].some(k=>skillStats[j].includes(k)))links.push([i,j]);
}
return assign=>{
let shared=0;
for(const pair of links)shared=shared*2+ +(assign[pair[0]]===assign[pair[1]]);
const order=hasEgg?solverEggReachKey(combo,assign,neutral)+'|'+shared:shared;
if(scanned.has(order))return true;
scanned.add(order);
return false;
};
}
function solverRegionLinked(vars,constraints,moving,candidate,limits){
const root=vars.map((v,i)=>i),up=i=>root[i]===i?i:root[i]=up(root[i]),each=(c,f)=>c.any?c.any.forEach(x=>each(x,f)):c.expr&&c.expr.forEach(x=>x.term.depends.forEach(f));
for(const c of constraints){let a=-1;each(c,vi=>{const r=up(vi);if(a<0)a=r;else if(r!==a)root[r]=a;});}
const live=new Set();vars.forEach((v,i)=>{if(moving(i))live.add(up(i));});
for(const c of constraints){let open=false;each(c,vi=>{if(live.has(up(vi)))open=true;});if(!open&&!limits(c,null,candidate))return false;}
return true;
}
function solverDecisionRules(make,limits){
const rules=[],atoms=[],damageParts={min:0,max:1,head:2,hitmin:3,hitmax:4,none:5,gain:6};
let rangeCount=0;
return(termId,part,rhs,sum,sign,last,values,pointId)=>{
const row=rules[sum]||(rules[sum]=new Map());
const id=termId*128+(sum?damageParts[part]*16:0)+damageParts[last]*2+(sign>0?1:0);
const first=row.get(id);
let rule=first;
while(rule&&rule.rawRhs!==rhs)rule=rule.nextRhs;
if(!rule){
const peer=first||row.get(id^1),range=sign*(peer?Math.abs(peer.range):++rangeCount);
if(first)rule={expr:first.expr,op:'ge',rhs:rhs+first.rhs-first.rawRhs,rawRhs:rhs,nextRhs:first,range,directions:first.directions,axis:first.axis};
else rule=make(termId,part,rhs,sum,sign,last,range,atoms,damageParts);
row.set(id,rule);
}
if(rule.point!==pointId){
rule.point=pointId;
rule.held=limits(rule,null,values);
}
return rule;
};
}
function solverDecisionCuts(constraints,cuts,meets){
const serial=++cuts.serial;
for(const c of constraints){
if(!c.all&&(c.open===false||!c.expr.length&&!meets(c,0)))return true;
const i=Math.abs(c.range),value=c.range>0?c.rhs:-c.rhs;
if(cuts.stamp[i]!==serial){cuts.stamp[i]=serial;cuts.lo[i]=-Infinity;cuts.hi[i]=Infinity;}
if((c.op==='ge')===(c.range>0))cuts.lo[i]=Math.max(cuts.lo[i],value);else cuts.hi[i]=Math.min(cuts.hi[i],value);
if(cuts.lo[i]>cuts.hi[i])return true;
}
return false;
}
function solverSingleRegion(proof,instances,combo,skills){
return proof.rating==='gold'&&instances.length===1&&!instances[0].metal&&
combo.every((v,ci)=>v.at===0||!isSolverNonDamageRemoval(v)&&!actionPlus1(skills[ci],v.equip)&&
(skills[ci].miss!==v.at||SolverActionGate.atError(v,skills[ci],1,0)));
}
function solverDamageSeries(v,sk,hex,n,els,mul,lv){
const hits=SolverActionGate.hits(v),eff=actionPlus1(sk,v.equip),force=els&&getFourceEls(sk,els,true);
const metal=solverFieldMetal&&isMetalHex(hex);
let prior,damage;
return stats=>{
const hit=metal?metalChipPerHit(sk,v.equip):solverSkillHitRange(sk,stats,hex,force,eff,v.equip,n,prior);
if(hit!==prior){
prior=hit;
damage=solverActionDamage(sk,hex,els,hit||{min:0,max:0},hits,mul,lv);
}
return damage;
};
}
function solverScreenOrders(context,e,orange,key,longProof,below){
const{bat,hexId,isMetal,T,_offTargets,singleNonMetal,_offProofs}=context,g=_solverGoldState;
const two=e.combo.length>SOLVER_ROUND_SIZE,mercyAt=solverMercyIndex(e.combo),spare=two&&bat-e.combo.reduce((sum,v)=>sum+v.at,0);
const plain=!solverFieldMetal&&!e.combo.some(v=>isSolverNonDamageRemoval(v)&&v.id!==SKILL_ID.みのがす);
const mixedMetal=solverFieldMetal&&T>1&&(!isMetal||_offTargets.some(g=>!isMetalHex(g.hex)))&&e.combo.some(isMetalExecutionAction)&&e.combo.every(v=>!isSolverNonDamageRemoval(v)||isMetalExecutionAction(v)||v.id===SKILL_ID.みのがす);
const metalTail=mixedMetal&&isMetal&&mercyAt<0&&e.combo.some(v=>v.metalFirst);
let windowRows=null,fieldProof,paper,strict=false,strictProof;
const form=()=>{
if(!paper){const eggs=e.combo.reduce((n,v)=>n+solverEggSource(v),0);paper={eggs,ids:solverComboActionSignature(e.combo,true).split('\x1e'),fEls:getFourceEls(e.combo),boost:eggs?getTensionTier(eggs).mul:1};}
return paper;
};
const windowOK=(c,end,grade,unordered)=>{
if(end!==undefined){
if(!fieldProof){
const field=solverStructureStep(_offTargets,true),{transitions,masks:fields}=field;
const full=(1<<T)-1,choices=new Map(),targets=fields[full];
const{ids,fEls,eggs,boost}=form(),levels=eggs&&(longProof||metalTail)?{}:null;
const priority=strict||((plain||metalTail)&&(mercyAt<0||_solverSearchLimited||solverGoldFound()&&!below)?solverGoldFound()&&!below:undefined);
let main=0,mercy=0;
for(let t=0;t<T;t++){if(!targets[t].groupIdx)main|=1<<t;if(targets[t].death>0)mercy|=1<<t;}
for(let n=levels?0:eggs;n<=eggs;n++){
const tier=n?getTensionTier(n).mul:1,table=tier===boost?choices:new Map(),buffs=tier+'|'+(fEls||'')+'|'+(priority===undefined?'':+priority)+'|';
if(levels)levels[tier]=table;
for(let ci=0;ci<e.combo.length;ci++){
const v=e.combo[ci];
if(table.has(v))continue;
const key=buffs+ids[ci],cached=transitions.get(key);
if(cached){table.set(v,cached);continue;}
const execute=mixedMetal&&isMetalExecutionAction(v),states=v.at>0&&!execute?solverMaskHits(e.combo,ci,ids,tier,fEls,targets,fields,mixedMetal,priority):[];
if(execute)for(let mask=1;mask<=full;mask++){
const edges=states[mask]=[];
for(let t=0;t<T;t++){const take=1<<t;if((take&mask)&&isMetalHex(targets[t].hex))edges.push({take,can:take,hit:0});}
}
if(!(v.at>0))for(let mask=1;mask<=full;mask++){
const take=v.id===SKILL_ID.みのがす?mask&mercy:0;
states[mask]=v.id!==SKILL_ID.みのがす||take&&(!(mercy&main)||(mask&main)!==main)?[{take,can:take,hit:0}]:[];
}
table.set(v,states);transitions.set(key,states);
}
}
const cache=_solverDmgCache.search;
const envelope=!solverFieldMetal&&(cache.envelope||(cache.envelope={pairs:new Map(),gaps:new Map()}));
const ratios=envelope&&eggs&&(cache.ratios||(cache.ratios=new Map()));
const sweep=(v,sk,stat,inst,n,els,mul,r,list)=>{
const at=solverDamageSeries(v,sk,inst.hex,n,els,mul,99),stats={...EXT_STATS};
let prior;
for(let x=solverStatMin(stat,v.equip);x<=999;x++){
stats[stat]=x;
const w=at(stats);
if(w!==prior&&w.max>0){
const a=w.min,b=w.max;
if(a*r[1]>r[0]*b){r[0]=a;r[1]=b;}
if(list){list.pairs.push(a,b);if(b>list.top){list.top=b;list.slope=a/b;}}
}
prior=w;
}
};
const ceil=targets.map(inst=>{
const cap=inst.hpLow-1;
if(solverFieldMetal)return cap;
const lists=eggs?null:[];
let p=0,q=1;
for(let ci=0;ci<e.combo.length;ci++){
const v=e.combo[ci];
if(!(v.at>0)||isSolverNonDamageRemoval(v))continue;
const prefix=ids[ci]+'|'+inst.hex+'|',key=prefix+(fEls||'')+'|'+T;
let list=envelope.pairs.get(key);
if(list===null)return cap;
if(!list||eggs){
const sk=lookupSkill(v.id),stat=sk?solverConditionStatKeys(sk):[];
if(stat.length!==1){if(!eggs)envelope.pairs.set(key,null);return cap;}
if(!eggs)list={key,pairs:[],slope:0,top:-1,rho:[0,1]};
const boosts=eggs&&solverEggDamageAction(v,sk)?eggs:0;
for(let n=1;n<=(atkDecay(sk)?Math.min(T,5):1);n++)for(const els of fEls?[null,fEls]:[null]){
if(!eggs){
sweep(v,sk,stat[0],inst,n,els,1,list.rho,list);
}else for(let k=list?1:0;k<=boosts;k++){
const mul=k?getTensionTier(k).mul:1,id=prefix+n+'|'+(els||'')+'|'+mul;
let r=ratios.get(id);
if(!r){
r=[0,1];
sweep(v,sk,stat[0],inst,n,els,mul,r);
ratios.set(id,r);
}
if(r[0]*q>p*r[1]){p=r[0];q=r[1];}
}
}
if(!eggs)envelope.pairs.set(key,list);
}
if(lists)lists.push(list);
if(list&&list.rho[0]*q>p*list.rho[1]){p=list.rho[0];q=list.rho[1];}
}
let best=Math.min(cap,Math.floor(p*cap/q));
if(lists)for(const{slope}of lists){
let sum=0;
for(const list of lists){
const id=list.key+'|'+slope;
let gap=envelope.gaps.get(id);
if(gap===undefined){gap=0;for(let i=0;i<list.pairs.length;i+=2)gap=Math.max(gap,list.pairs[i]-slope*list.pairs[i+1]);envelope.gaps.set(id,gap);}
sum+=gap;
}
best=Math.min(best,Math.floor(slope*cap+sum+1e-7));
}
return best;
});
fieldProof={field,full,main,targets,choices,levels,ceil,mercyAction:e.combo[mercyAt],spent:new Float64Array((e.combo.length+1)*4*T),removed:spare===solverRoundCost(e.combo,T,true),dead:new Set(),keys:new Float64Array(e.combo.length+1)};
}
const{full,main,targets,choices,levels,ceil,spent,removed,mercyAction,dead,keys}=fieldProof,width=T*4;
const gold=solverGoldFound(),goal=grade?2:1;
let deep=0,known=-1,allocation;
for(let k=0,key=(c.length*10+end+1)*2+ +gold;!unordered&&k<c.length;k++){const i=e.combo.indexOf(c[k]);if(i<0)break;keys[k]=key=key*16+i+1;known=k;if(dead.has(key))return false;}
const tail=(longProof||metalTail)&&!unordered&&(fieldProof.tail||(fieldProof.tail=new Int32Array(c.length+1)));
if(tail){
const suffix=fieldProof.suffix||(fieldProof.suffix=new Map());
tail[c.length]=1;
for(let ci=c.length-1;ci>=0;ci--){
const v=c[ci],states=choices.get(v)||(v.id===SKILL_ID.みのがす&&choices.get(mercyAction));
if(!states){tail[ci]=-1;continue;}
const next=tail[ci+1],table=solverMapEntry(suffix,states);
let allowed=table.get(next);
if(allowed===undefined){
allowed=0;
for(let mask=1;mask<=full;mask++){
edges:for(const edge of states[mask]){
for(let take=edge.can;;take=(take-1)&edge.can){
if(next>>>(mask^take)&1){allowed|=1<<mask;break edges;}
if(!take)break;
}
}
}
table.set(next,allowed);
}
tail[ci]=ci===SOLVER_ROUND_SIZE?allowed&(removed?~(1<<full):1<<full):allowed;
if(!tail[ci])return 0;
}
}
let slots=0,extent=1,memo,stamp,front,previous,unit,books;
const charges=unordered?form().eggs+1:1;
if(unordered){
const{ids}=form(),byId=new Map();
previous=[];unit=[];
const once=solverOnceMap(c);
if(once){const groups=new Map();for(let i=0;i<c.length;i++)if(once.has(c[i])){const id=once.get(c[i]);groups.set(id,(groups.get(id)||0)|1<<i);}
books=[...groups.values()].filter(bits=>bits&(bits-1));}
for(let i=0;i<c.length;i++){
const id=ids[i],prior=byId.get(id);
previous[i]=prior?1<<prior.last:0;
if(prior){prior.last=i;prior.count++;}else byId.set(id,{last:i,count:1});
if((unordered>1||c[i].at>0)&&!(metalTail&&isMetalExecutionAction(c[i])))slots|=1<<i;
}
for(const group of byId.values()){group.step=extent;extent*=group.count+1;}
for(const id of ids)unit.push(byId.get(id).step);
const size=extent*(full+1)*charges,field=fieldProof.field;
if(!field.front||field.front.mark.length<size)field.front={mark:new Uint32Array(size),rows:new Uint32Array(size),bounds:new Float64Array(width*32),next:new Int32Array(32),stamp:0};
memo=field.front.mark;front=field.front;stamp=++front.stamp;front.used=0;
}
const possible=(ci,mask,rest,code,available=0,chip=0)=>{
if(tail&&!(tail[ci]>>>mask&1)){deep=c.length-1;return 0;}
if(ci>deep)deep=ci;
const last=ci===c.length-1,src=ci*width,dest=src+width;
if(unordered){
const key=(code*(full+1)+mask)*charges+available,head=memo[key]===stamp?front.rows[key]:-1;
for(let row=head;row>=0;row=front.next[row]){
let dominated=true;
for(let t=0,a=src,b=row*width;t<T;t++,a++,b++)if(mask>>t&1&&(spent[a]>front.bounds[b]||spent[a+T]>front.bounds[b+T]||spent[a+2*T]<front.bounds[b+2*T]||spent[a+3*T]<front.bounds[b+3*T])){dominated=false;break;}
if(dominated)return 0;
}
const row=front.used++,at=row*width;
if(at===front.bounds.length){const wide=new Float64Array(at*2),links=new Int32Array(row*2);wide.set(front.bounds);links.set(front.next);front.bounds=wide;front.next=links;}
for(let t=0;t<width;t++)front.bounds[at+t]=spent[src+t];
front.next[row]=head;front.rows[key]=row;memo[key]=stamp;
}
let best=0;
for(let options=unordered?(slots>>ci&1?rest&slots:rest&(1<<ci)):1<<ci;options;options&=options-1){
const bit=options&-options,i=31-Math.clz32(bit);
if(unordered&&previous[i]&rest)continue;
if(books&&ci===SOLVER_ROUND_SIZE-1&&books.some(pair=>!(pair&(rest^bit))||!(pair&~(rest^bit))))continue;
const v=c[i],budget=unordered&&available&&solverEggDamageAction(v)?available:0;
if(v.earlyKill&&!last||mercyAt<0&&!last&&weaponMetaValue(v.equip,'wmul'))continue;
for(let use=budget;use>=0;use--){
const states=(allocation?levels[allocation[ci]||1]:unordered&&levels?levels[use?getTensionTier(use).mul:1]:choices).get(v)||(v.id===SKILL_ID.みのがす&&choices.get(mercyAction));
if(!states)return 2;
edges:for(const edge of states[mask]){
const keepAll=ci<end||ci<SOLVER_ROUND_SIZE&&!removed||unordered&&mask===full&&mercyAt>=0&&context.walk.planType==='mercy_first'&&v.id!==SKILL_ID.みのがす;
if(!last&&edge.random)continue;
let may=keepAll?0:edge.can,must=last?mask:edge.take||0,uncertain=0;
if(must&~may)continue;
for(let t=0,bit=1;t<T;t++,bit<<=1){
if(!(mask&bit))continue;
const inst=targets[t],d=edge.hit&bit?edge.damage[t]:null,hi=spent[src+t]+(d?d.max:0),lo=spent[src+T+t]+(d?d.min:0);
if((may&bit)&&d&&(hi<inst.hpLow||((lo<inst.hp||SolverActionGate.hitRejectReason(inst,d.min))&&(!last||gold||++uncertain>1)))){if(must&bit)continue edges;may&=~bit;}
const prior=spent[src+2*T+t];
if(d&&d.head&&prior+d.head>=inst.hpLow)continue edges;
if(last)continue;
const chip=prior+(d?d.chip:0),spread=spent[src+3*T+t]+(d?Math.max(d.spread,d.chip-d.min):0),cap=inst.hpLow-1;
if(chip>cap){if(!(may&bit))continue edges;must|=bit;}
spent[dest+t]=Math.min(hi,cap);spent[dest+T+t]=Math.min(lo,cap-spread,ceil[t]);spent[dest+2*T+t]=chip;spent[dest+3*T+t]=spread;
}
if(must&~may)continue;
const free=may&~must,ordered=tail&&!levels&&c[ci+1]===v&&!(edge.hit&(edge.hit-1));
for(let extra=free;;extra=(extra-1)&free){
const take=must|extra,left=mask^take;
if(!take&&edge.hit<chip)break;
if((left===0)===last&&(!unordered||!last||!available||use===available)&&(!use||last||!!(take&main))&&
(!unordered||!last||v.id!==SKILL_ID.みのがす||SolverActionGate.mercyPhaseOK(g.mode,!!((full^mask)&~main)&&!!(take&~main)))&&(edge.take!==undefined||!(take&~main)||(mask&main)!==main||(take&main))&&
(ci!==SOLVER_ROUND_SIZE-1||removed===(left!==full))){
const rank=last?(uncertain?1:2):possible(ci+1,left,rest^bit,unordered?code+unit[i]:0,unordered?available-use+solverEggSource(v):0,!take&&ordered?edge.hit:0);
if(rank>=goal)return rank;
if(rank)best=rank;
}
if(!extra)break;
}
}
}
}
return best;
};
const kin=unordered>1&&!form().eggs&&(fieldProof.field.kin||(fieldProof.field.kin={kinds:new Map(),known:new Map()})),marks=kin&&solverOnceMap(c);
const kinKey=kin&&c.map(v=>{const st=choices.get(v)||choices.get(mercyAction);return(st.kind===undefined?st.kind=solverMapEntry(kin.kinds,JSON.stringify(st,(k,x)=>x===Infinity?'i':x),()=>kin.kinds.size):st.kind)+(v.earlyKill?'k':'')+(marks&&marks.has(v)?'o'+marks.get(v):'');}).sort().join()+'|'+removed+goal+ +gold;
const bound=kin&&kin.known.has(kinKey)?kin.known.get(kinKey):possible(0,full,(1<<c.length)-1,0);
if(kin)kin.known.set(kinKey,bound);
if(unordered)return bound;
if(!bound&&deep<=known)dead.add(keys[deep]);
if(!bound||!levels)return bound;
let rank=0;
buildSolverEggAssignments(c,undefined,plan=>{
allocation=plan;rank=Math.max(rank,possible(0,full));return rank>=Math.min(goal,bound);
});
return rank;
}
if(!windowRows){
const{ids,fEls,boost}=form();
windowRows=_offTargets.map((g,i)=>{
const mon=MONSTER_DB[g.hex],H=mon.s[0],single=(g.count||1)===1,row=new Map();
e.combo.forEach((v,ci)=>{
if(!(v.at>0)||row.has(v))return;
const sk=lookupSkill(v.id),kind=SolverActionGate.targetKind(sk);
if(!sk){row.set(v,{min:Infinity,spread:0,last:false,must:false});return;}
if(SolverActionGate.ally.includes(kind)||!solverMayHit(v,sk,g,i))return;
const spread=solverMinimumDamageBound(v,g.hex,null,fEls,false,true).spread;
const aimed=v.tgtGroup===i&&SolverActionGate.locksGroup(sk);
row.set(v,{min:solverPaperDamageUpperBound(e.combo,g.hex,boost,fEls,ids,ci).min,spread,last:single&&aimed&&(kind==='G'||kind==='S'),must:kind==='A'||aimed&&(kind==='G'||single&&kind==='S')});
});
return{H,floor:H-monHpMin(H)+1,row,need:mercyAt<0||!(g.death>0)||!i};
});
}
if(c&&c.some(v=>v.at>0&&!e.combo.includes(v)))return true;
const actions=c||e.combo,last=actions.length-1,extra=windowRows.extra||(windowRows.extra=[]);
const fits=(X,k)=>{
const K=X.row.get(actions[k]);
if(!K)return false;
let need=X.floor,sum=K.min,n=0;
for(let p=0;p<(c?k:actions.length);p++){
if(p===k)continue;
const v=X.row.get(actions[p]);
if(!v)continue;
if(c?v.must:v.last){need+=v.spread;sum+=v.min;}
else if(v.spread)extra[n++]=v;
else sum+=v.min;
}
if(K.min<need)return false;
if(sum>=X.H)return true;
for(let mask=(1<<n)-1;mask;mask--){
let total=sum,floor=need;
for(let bits=mask;bits;bits&=bits-1){
const v=extra[31-Math.clz32(bits&-bits)];
total+=v.min;floor+=v.spread;
}
if(total>=X.H&&K.min>=floor)return true;
}
return false;
};
let first=0,finish=!c||!(c[last].at>0),uncertain=0;
for(let i=0;i<windowRows.length;i++){
const X=windowRows[i];
if(!X.need)continue;
let k=first;
if(c)for(let p=last;p>k;p--){const v=X.row.get(c[p]);if(v&&v.last){k=p;break;}}
while(k<=last&&!fits(X,k))k++;
if(k>last){
if(!c&&grade===false&&!uncertain++)continue;
return false;
}
if(!i&&c)first=k;
if(!finish&&(k===last||fits(X,last)))finish=true;
}
return finish;
};
if(longProof&&two&&plain&&!context.dispatched&&
(mercyAt<0||mercyAt===e.combo.length-1&&context.walk.planType!=='mercy_first'&&
(solverRaceMulIndex(e.combo)>=0||!e.combo.some(v=>v.at>0&&getSkillEquipOpts(v.id,hexId,'multiplier').length)))){
const checked=context.clearance||(context.clearance=new WeakSet());
if(!checked.has(e.combo)){
const small=T<SOLVER_ROUND_SIZE&&context.planType==='kill_all';
if((small&&!windowOK(null,undefined,solverGoldFound()))||!windowOK(e.combo,-1,false,true)){
const failed={combo:e.combo,proof:null,kills:new Set()};
_offProofs.set(key,{gold:failed,orange:failed,below:true,trials:context.remote?0:[]});
}else checked.add(e.combo);
}
}
if((!context.remote||metalTail)&&!_offProofs.has(key)){
const exec=isMetal?e.combo.findIndex(isMetalExecutionAction):-1;
let impossible=two&&spare!==solverRoundCost(e.combo,T,true)&&(exec>=0&&exec<SOLVER_ROUND_SIZE&&(e.combo[exec].metalFirst||mercyAt<0)||
mixedMetal&&!isMetal&&mercyAt<0&&!spare&&!e.combo.some((v,i)=>i>=SOLVER_ROUND_SIZE&&v.at>0&&!isMetalExecutionAction(v))||
!isMetal&&e.combo[0].id===SKILL_ID.おうえん&&!e.combo.some((v,ci)=>v.id===SKILL_ID.ザラキーマ||ci&&ci<SOLVER_ROUND_SIZE&&(v.id===SKILL_ID.みのがす||solverEggPass(v))));
const endings=!impossible&&singleNonMetal&&context.endings?context.endings(e.combo):undefined;
if(endings===0)impossible=true;
if(!impossible&&(metalTail?!context.dispatched:!isMetal&&T>1&&(longProof||!two||mercyAt<0)&&
(e.combo[e.combo.length-1].id!==SKILL_ID.みのがす||solverRaceMulIndex(e.combo)>=0)&&plain)){
const living=_offTargets.map((g,i)=>({g,i,count:mercyAt>=0&&g.death>0?(i===0?1:0):g.count})).filter(({g,count})=>count>0&&!(solverFieldMetal&&isMetalHex(g.hex)));
const need=living.map(({g,count})=>{
const target=MONSTER_DB[g.hex];
return target?count*monHpMin(target.s[0]):NaN;
});
if(need.length>0&&need.length<=(metalTail?2:3)&&need.every(Number.isFinite)){
const{ids,fEls,boost}=form(),groups=need.length;
const hp=living.map(({g})=>MONSTER_DB[g.hex].s[0]);
const minNeed=living.map(({count},i)=>hp[i]*count);
const optionMax=[],optionMin=[];
const block=solverBlockRuleEnabled();
let known=true,choices=0;
for(let ci=0;ci<e.combo.length;ci++){
const action=e.combo[ci];
if(!(action.at>0)||solverFieldMetal&&isMetalExecutionAction(action))continue;
const sk=lookupSkill(action.id),kind=SolverActionGate.targetKind(sk);
if(!kind){known=false;break;}
const antiBlock=!block||solverActionAntiBlock(action);
for(let target=0;target<groups;target++){
const{g,i,count}=living[target];
let high=0,low=0;
if(solverMayHit(action,sk,g,i,antiBlock)){
const hits=kind==='A'||kind==='G'?count:1;
const damage=solverPaperDamageUpperBound(e.combo,g.hex,boost,fEls,ids,ci);
high=damage.max*hits;
low=damage.min*hits;
}
if(!Number.isFinite(high)||!Number.isFinite(low)){known=false;break;}
need[target]-=high;minNeed[target]-=low;
if(kind!=='A'){const slot=choices*groups+target;optionMax[slot]=high;optionMin[slot]=low;}
}
if(!known)break;
if(kind!=='A')choices++;
}
if(known){
const fits=left=>{
let uncertain=0;
for(let g=0;g<groups;g++)if(need[g]>0||minNeed[g]>hp[g]||minNeed[g]>0&&++uncertain>+!solverGoldFound())return false;
if(!left)return true;
const slot=(left-1)*groups;
for(let g=0;g<groups;g++){need[g]+=optionMax[slot+g];minNeed[g]+=optionMin[slot+g];}
for(let g=0;g<groups;g++){
need[g]-=optionMax[slot+g];minNeed[g]-=optionMin[slot+g];
if(fits(left-1))return true;
need[g]+=optionMax[slot+g];minNeed[g]+=optionMin[slot+g];
}
for(let g=0;g<groups;g++){need[g]-=optionMax[slot+g];minNeed[g]-=optionMin[slot+g];}
return false;
};
impossible=!fits(choices);
if(!impossible&&!metalTail&&solverGoldFound()&&(!two||mercyAt<0))impossible=!windowOK(null);
}
}
}
if(impossible){
const failed={combo:e.combo,proof:null,kills:new Set()};
_offProofs.set(key,{gold:failed,orange:failed,trials:context.remote?0:[]});
return failed;
}
if(context.remote){
(context.clearance||(context.clearance=new WeakSet())).add(e.combo);
return;
}
if(g&&singleNonMetal)g.layouts=new Set();
const onlyExec=two&&isMetal&&mercyAt<0&&_offTargets.every(g=>isMetalHex(g.hex));
const safe=c=>{const fi=solverFinalActionIndex(c,true);return!singleNonMetal||fi===undefined||solverKillerFormOK(c[fi],hexId,null);};
return solverLocalOrders(context,e,key,below,endings,(orders,trials,found,won,verify,valid)=>{
const checkMercy=mercyAt>=0&&(context.walk.guardedAfter||isMetal&&orders);
let alwaysRemove,roomForOrders=true;
if(!solverFieldMetal&&T>1&&two){
const field=solverStructureStep(_offTargets),block=solverBlockRuleEnabled();
const slot=block?'blockedChips':'chips',bounds=field[slot]||(field[slot]=new WeakMap()),chips=[];
const sameRound=!spare;
let mandatory=0,capacity=0;
alwaysRemove=new Set();
for(const t of buildSimInstances(_offTargets))capacity+=t.hpLow-1;
for(const v of e.combo){
if(v.id===SKILL_ID.みのがす){mandatory++;alwaysRemove.add(v);continue;}
if(!(v.at>0)||isSolverNonDamageRemoval(v))continue;
let b=bounds.get(v);
if(!b){
let min=Infinity,forced=true;
const sk=lookupSkill(v.id),anti=!block||solverActionAntiBlock(v,sk);
for(let i=0;i<_offTargets.length;i++){
const g=_offTargets[i];
if(!solverMayHit(v,sk,g,i,anti))continue;
const d=solverMinimumDamageBound(v,g.hex,null,null,false);
min=Math.min(min,d.chip);
if(!d.removal)forced=false;
}
bounds.set(v,b={min,forced});
}
if(b.forced){mandatory++;alwaysRemove.add(v);}else chips.push(b.min);
}
chips.sort(solverOrder.numberDesc);
for(let i=Math.max(0,T-mandatory);i<chips.length;i++)capacity-=chips[i];
roomForOrders=mandatory<=T&&capacity>=0&&(!sameRound||mandatory<=e.combo.length-SOLVER_ROUND_SIZE);
if(!sameRound)alwaysRemove=null;
}
const neutralMemo=T>1&&!isMetal&&two?{party:NEUTRAL_PARTY(),layouts:new Map(),prefix:new Map(),once:solverOnceMap(e.combo)}:null;
const shut=!isMetal&&!solverFieldMetal&&!e.combo.some(v=>v.id===SKILL_ID.ためる||FOURCE_EL[v.id]||v.priSwap)&&(context.offShut||(context.offShut=new Map()));
const signature=solverGoldFound()&&(context.walk.planType==='mercy_first'||context.walk.planType==='kill_all'&&longProof)&&solverOrder.cluster(e.combo);
if(signature&&context.orderGroup!==signature){context.orderGroup=signature;context.seenOrders=null;}
const seenOrders=context.seenOrders||(context.seenOrders=new Map());let proofSeen;
const proveBody=(c,acceptActions,initial=false)=>{
if(!valid(c,acceptActions,initial))return false;
const pos=acceptActions?solverMercyIndex(c):mercyAt;
if(onlyExec&&spare!==solverRoundCost(c,T,c.some((v,i)=>i<SOLVER_ROUND_SIZE&&isMetalExecutionAction(v)))||checkMercy&&solverMercyBlocks(c,context.walk,pos))return false;
if(!initial&&alwaysRemove&&alwaysRemove.size){
for(let i=0;i<SOLVER_ROUND_SIZE;i++)if(alwaysRemove.has(c[i]))return false;
}
if(!initial&&(!isMetal||metalTail)&&!c.some(_actionPri)){
let cut=0,top=-1,used=0;
for(let ci=0;ci<c.length;ci++){
const v=c[ci];let o=-1;
for(let j=0;j<e.combo.length&&o<0;j++)if(e.combo[j]===v&&!(used>>j&1))o=j;
used|=1<<o;
const hit=o>=0&&actionAtUnstable(v,0,0);
if(isSolverNonDamageRemoval(v)){top=-1;if(metalTail)cut++;}
else if(ci===c.length-1)cut++;
else if(hit&&o>top)top=o;
else if(hit){cut++;top=-1;}
}
if(cut>T||cut>context.walk.effMon&&context.walk.planType==='mercy_first'&&mercyAt>=0)return false;
}
if(!acceptActions){
if(endings===undefined&&!safe(c))return false;
}
const end=orders?pos:-1;
if(longProof&&end>=0&&two&&spare!==solverRoundCost(c,T,end<SOLVER_ROUND_SIZE))return false;
if(end>=SOLVER_ROUND_SIZE-1&&c[0].id===SKILL_ID.おうえん&&c.slice(1,SOLVER_ROUND_SIZE).every((v,q)=>q+1===end||!solverEggPass(v)))return false;
if(T>1&&!isMetal&&(longProof&&end>0||solverGoldFound())&&plain){
for(let p=0;p<end;p++){
const v=c[p],sk=v.at>0&&lookupSkill(v.id),kind=sk&&!isHitBased(sk)&&sk.at[1]>0&&SolverActionGate.targetKind(sk);
const n=kind==='A'?T-solverElementWhiffCount(sk.el,_offTargets,true):kind==='G'?v.tgtGroup===undefined?Math.max(..._offTargets.map(g=>g.count||1)):_offTargets[v.tgtGroup].count||1:0;
if(n&&SolverActionGate.atError(v,sk,n))return false;
}
if(!initial&&solverGoldFound()&&!windowOK(c))return false;
}
const state=initial?found.state:{};
if(two&&(plain||mixedMetal)&&(c[c.length-1].id!==SKILL_ID.みのがす?T>1:longProof&&!initial)){
const grade=longProof&&!solverGoldFound()&&c[c.length-1].at>0,rank=windowOK(c,end,grade);
if(!rank)return false;
if(grade)state.tailRank=rank;
const couple=(plain||metalTail)&&!below&&fieldProof&&!form().fEls&&(metalTail||!c.some(v=>isSolverRandomTargetSkill(lookupSkill(v.id))))&&(()=>{
const{targets:field,choices,main,mercyAction,tail}=fieldProof,memo=neutralMemo&&neutralMemo.layouts?neutralMemo:null,party=neutralMemo?neutralMemo.party:NEUTRAL_PARTY(),tables=_solverDmgCache.search.coupled||(_solverDmgCache.search.coupled=new Map());
const seeds=new Map(),domains=new Map(),cached=[],chips=[],owners=[],extra=bat-c.reduce((n,v)=>n+(v.at||0),0),round=solverRoundCost(c,field.length,true);
solverNeutralLayouts(c,party,memo,new Map(),assign=>{
const vars=solverConditionVariables(c,assign,_offTargets),use=[],key=assign.join();
let lost=false,seed=null,boost={};
for(let ci=0;ci<c.length;ci++){
const v=c[ci],keys=v.at>0&&!isSolverNonDamageRemoval(v)?solverConditionStatKeys(lookupSkill(v.id),false,c,assign,ci):[],reads=vars.filter(x=>solverVarReads(x,assign[ci],keys));
if(reads.length>1){seeds.set(key,null);return false;}
use.push(reads.length?vars.indexOf(reads[0]):-1);
}
let domain=use.join();
for(const x of vars)domain+='|'+x.key+':'+x.floor+':'+(x.ceiling||999);
if(vars.bonds)domain+=vars.bonds.key;
const table=(ci,t,n)=>{
const slot=(ci*field.length+t)*6+n,hit=cached[slot];
if(hit)return hit;
const v=c[ci],x=use[ci]<0?null:vars[use[ci]],lo=x?x.floor:0,top=x?x.ceiling||999:0,mul=boost[ci]||1,lv=mul>1?actorLv(party,assign,ci):99,hits=SolverActionGate.hits(v),key=v.id+'|'+(v.equip||'')+'|'+hits+'|'+field[t].hex+'|'+n+'|'+(x?x.key+':'+lo+':'+top:'')+'|'+mul+':'+lv;
let r=tables.get(key);
if(!r){
const sk=lookupSkill(v.id),at=solverDamageSeries(v,sk,field[t].hex,n,null,mul,lv),base=party[assign[ci]].stats,stats=x?{...base}:base;
r={mn:new Float64Array(top-lo+1),mx:new Float64Array(top-lo+1),hd:hits>1||mul>1?new Float64Array(top-lo+1):null};
for(let i=0;i<=top-lo;i++){
if(x&&!x.keys)stats[x.key]=lo+i;
const w=at(x&&x.keys?cloneSolverConditionParty(party,[x],[lo+i])[x.index].stats:stats);
r.mn[i]=w.min;r.mx[i]=w.max;if(r.hd)r.hd[i]=w.head;
}
const end=r.mx.length-1,a=r.mx[end]>0?r.mn[end]/r.mx[end]:0;
r.a=a;r.b=-Infinity;for(let i=0;i<=end;i++)r.b=Math.max(r.b,r.mn[i]-a*r.mx[i]);
r.pos=r.mn.findIndex((x,i)=>x>0||r.mx[i]===0);if(r.pos<0)r.pos=end+1;
let j=r.pos+1;while(j<=end&&r.mn[j]>=r.mn[j-1]&&r.mx[j]>=r.mx[j-1]&&(!r.hd||r.hd[j]>=r.hd[j-1]))j++;r.tail=j>end;
tables.set(key,r);
}
return cached[slot]=r;
};
const side=(rule,q)=>q.a||(rule.ge?q.r.mn:q.r.mx);
const fits=(L,H,cons)=>{
for(let changed=true;changed;){
changed=false;
if(vars.bonds)for(const{i,j,d,cap}of vars.bonds){
const gap=d+vars[j].floor-vars[i].floor,top=999-vars[j].floor;
const lo=cap?Math.min(L[i]-gap,top):L[i]-gap,hi=H[j]+gap;
if(lo>H[j])return false;
if(lo>L[j]){L[j]=lo;changed=true;}
if(hi<H[i]&&(!cap||H[j]<top)){H[i]=hi;changed=true;}
}
for(const rule of cons){
const{list,rhs,ge,cap}=rule;
if(ge){
const killer=list[list.length-1];
for(let j=0;j<list.length-1;j++){
const q=list[j];
let p=j;
while(p&&chips[p-1].r.a<q.r.a){chips[p]=chips[p-1];p--;}
chips[p]=q;
}
let room=cap-(killer.r.hd?killer.r.hd[killer.vi<0?0:L[killer.vi]]:0),ub=0;
if(room<0)return false;
for(let j=0;j<list.length-1;j++){const q=chips[j],y=Math.min(q.r.mx[q.vi<0?0:H[q.vi]],room);ub+=q.r.a*y+q.r.b;room-=y;}
const need=Math.max(rhs-Math.floor(ub+1e-7),rhs-cap),u=killer.vi;
if(u<0){if(killer.r.mn[0]<need)return false;}
else{
if(killer.r.mn[H[u]]<need)return false;
let a=L[u],b=H[u];
while(a<b){const m=(a+b)>>1;if(killer.r.mn[m]>=need)b=m;else a=m+1;}
if(a>L[u]){L[u]=a;changed=true;}
}
}
const sum=(u,i)=>{let s=0;for(const q of list)if(q.vi===u)s+=side(rule,q)[q.vi<0?0:i];return s;};
let total=0,seen=0,n=0;
for(const q of list){
const u=q.vi;
total+=side(rule,q)[u<0?0:ge?H[u]:L[u]];
if(u>=0&&L[u]<H[u]&&!(seen>>u&1)){owners[n++]=u;seen|=1<<u;}
}
if(ge?total<rhs:total>rhs)return false;
for(let j=0;j<n;j++){
const u=owners[j],need=rhs-(total-sum(u,ge?H[u]:L[u]));
let a=L[u],b=H[u];
if(ge?sum(u,a)>=need:sum(u,b)<=need)continue;
if(ge){while(a<b){const m=(a+b)>>1;if(sum(u,m)>=need)b=m;else a=m+1;}if(a>L[u]){L[u]=a;changed=true;}}
else{while(a<b){const m=(a+b+1)>>1;if(sum(u,m)<=need)a=m;else b=m-1;}if(a<H[u]){H[u]=a;changed=true;}}
if(L[u]>H[u])return false;
}
}
}
return true;
};
const walk=(ci,mask,L,H,hits,cons,r1,chip=0)=>{
if(lost)return true;
if(ci===SOLVER_ROUND_SIZE&&extra!==(r1?round:0))return false;
if(ci===c.length){
if(mask)return false;
const used=[];
L=L.slice();H=H.slice();
let raised=0,lowered=0;
for(const rule of cons)for(const q of rule.list)if(q.vi>=0){
const bit=1<<q.vi;
if(!((raised|lowered)&bit))used.push(q.vi);
if(rule.ge)raised|=bit;else lowered|=bit;
}
if(vars.bonds)for(const b of vars.bonds){raised|=1<<b.j;lowered|=1<<b.i;}
for(const i of used){
if(!(lowered>>i&1))L[i]=H[i];
else if(!(raised>>i&1))H[i]=L[i];
}
const lowest=(L,H,order)=>{
const P=H.slice();
for(const u of order){
let a=L[u],b=P[u];
while(a<b){const m=(a+b)>>1;P[u]=m;if(cons.every(x=>!x.ge||x.list.reduce((s,q)=>s+side(x,q)[q.vi<0?0:P[q.vi]],0)>=x.rhs))b=m;else a=m+1;}
P[u]=a;
}
return fits(P,P.slice(),cons)&&!!(seed=P);
};
const apart=(L,H)=>cons.some(g=>g.ge&&cons.some(l=>{
if(l.ge||!l.list.some(q=>q.vi>=0&&L[q.vi]<H[q.vi]&&g.list.some(p=>p.vi===q.vi)))return false;
let high=0;
for(const q of l.list)high+=side(l,q)[q.vi<0?0:H[q.vi]];
if(high<=l.rhs)return false;
const own=new Set(),hulls=[],steps=[];
let kg=0,kl=0;
for(const q of g.list)if(q.vi<0)kg+=side(g,q)[0];else own.add(q.vi);
for(const q of l.list)if(q.vi<0)kl+=side(l,q)[0];else own.add(q.vi);
for(const u of own){
const pts=[];
for(let x=L[u];x<=H[u];x++){
let y=0,z=0;
for(const q of g.list)if(q.vi===u)y+=side(g,q)[x];
for(const q of l.list)if(q.vi===u)z+=side(l,q)[x];
while(pts.length&&pts[pts.length-1][0]===z&&pts[pts.length-1][1]<=y)pts.pop();
if(pts.length&&y<=pts[pts.length-1][1])continue;
while(pts.length>1){const[z1,y1]=pts[pts.length-2],[z2,y2]=pts[pts.length-1];if((y2-y1)*(z-z2)<=(y-y2)*(z2-z1))pts.pop();else break;}
pts.push([z,y]);
}
for(let i=1;i<pts.length;i++)steps.push([pts[i][1]-pts[i-1][1],pts[i][0]-pts[i-1][0]]);
hulls.push(pts);
}
return steps.some(([p,q])=>{
let s=q*kg-p*kl;
for(const pts of hulls){let b=-Infinity;for(const[z,y]of pts)b=Math.max(b,q*y-p*z);s+=b;}
return s<q*g.rhs-p*l.rhs;
});
}));
const exact=(L,H)=>{
if(!fits(L,H,cons))return false;
if(fits(L.slice(),L.slice(),cons)&&(seed=L)||fits(H.slice(),H.slice(),cons)&&(seed=H)||lowest(L,H,used)||lowest(L,H,used.slice().reverse()))return true;
if(apart(L,H))return false;
let u=-1,w=0;
for(const i of used)if(H[i]-L[i]>w){w=H[i]-L[i];u=i;}
if(u<0){seed=L;return true;}
const m=(L[u]+H[u])>>1,H2=H.slice(),L2=L.slice();
H2[u]=m;L2[u]=m+1;
return exact(L.slice(),H2)||exact(L2,H.slice());
};
return exact(L,H);
}
const v=c[ci],states=choices.get(v)||(v.id===SKILL_ID.みのがす&&choices.get(mercyAction)),last=ci===c.length-1;
if(!states)return lost=true;
if(tail&&!(tail[ci]>>>mask&1))return false;
edges:for(const edge of states[mask]){
if(edge.random&&!last)continue;
if(!(v.at>0)||isSolverNonDamageRemoval(v)){if(!(mask^(edge.take||0))===last&&walk(ci+1,mask^(edge.take||0),L,H,hits,cons,r1||ci<SOLVER_ROUND_SIZE&&!!edge.take))return true;continue;}
const hit=edge.hit&mask,sk=lookupSkill(v.id),fresh=[],one=SolverActionGate.targetKind(sk)==='S'&&v.at!==sk.miss,u=use[ci];
let need=0,can=ci<SOLVER_ROUND_SIZE&&extra!==round?0:hit,must=0;
for(let t=0,k=0;t<field.length;t++)if(hit>>t&1){
const r=table(ci,t,atkDecay(sk)?Math.min(++k,5):1);
if(!r.tail)return lost=true;
if(r.pos>(u<0?0:H[u]))continue edges;
let top=r.mn[u<0?0:H[u]],chip=r.mx[u<0?0:Math.max(r.pos,L[u])];
if(can&&SolverActionGate.hitRejectReason(field[t],top))can&=~(1<<t);
for(const q of hits[t]){top+=q.r.mn[q.vi<0?0:H[q.vi]];chip+=q.r.mx[q.vi<0?0:L[q.vi]];}
if(top<field[t].hp)can&=~(1<<t);
if(chip>=field[t].hpLow)must|=1<<t;
if(last&&can!==mask||must&~can)continue edges;
need=Math.max(need,r.pos);
fresh[t]=hits[t].concat({vi:u,r});
}
if(last&&can!==mask)continue;
const ordered=tail&&one&&u<0&&v===c[ci+1]&&use[ci+1]<0&&!boost[ci]&&!boost[ci+1];
for(let take=can;;take=(take-1)&can){
const left=mask^take;
if(!take&&hit<chip)break;
if(!left===last&&!(must&~take)&&(!tail||tail[ci+1]>>>left&1)&&(!(take&~main)||(mask&main)!==main||(take&main))){
const next=cons.slice(),own=hits.slice();
for(let t=0;t<field.length;t++)if(hit>>t&1){
own[t]=fresh[t];
next.push(take>>t&1?{list:fresh[t],rhs:field[t].hp,ge:true,cap:field[t].hpLow-1}:{list:fresh[t],rhs:field[t].hpLow-1,ge:false});
const q=fresh[t][fresh[t].length-1];
if(take>>t&1&&SolverActionGate.hits(v)>1)next.push({list:hits[t].concat({vi:q.vi,r:q.r,a:q.r.hd}),rhs:field[t].hpLow-1,ge:false});
}
const L2=L.slice(),H2=H.slice();
if(u>=0&&L2[u]<need)L2[u]=need;
if(fits(L2,H2,next)&&walk(ci+1,left,L2,H2,own,next,r1||ci<SOLVER_ROUND_SIZE&&!!take,!take&&ordered?hit:0))return true;
}
if(last||!take)break;
}
}
return false;
};
let value=false;
for(const{eggAssign}of buildSolverEggAssignments(c,{assign,chars:party})){
const tag=eggAssign?domain+JSON.stringify(eggAssign):domain;
value=domains.get(tag);
if(value===undefined){
boost=eggAssign||{};cached.length=0;
const ok=walk(0,(1<<field.length)-1,vars.map(()=>0),vars.map(x=>(x.ceiling||999)-x.floor),field.map(()=>[]),[],false);
value=!ok?false:lost||!seed?null:seed.map((o,i)=>vars[i].floor+o);
domains.set(tag,value);
}
if(value!==false)break;
}
seeds.set(key,value);
return metalTail&&value===false&&solverGoldFound()&&!vars.bonds&&!form().eggs&&vars.every((x,i)=>!x.keys&&use.indexOf(i)===use.lastIndexOf(i));
});
return seeds;
});
if(state.tailRank!==1&&plain&&!below&&!initial&&!solverGoldFound()){
const loose=fieldProof;
fieldProof=strictProof;strict=true;
const fits=windowOK(c,end,true);
strictProof=fieldProof;fieldProof=loose;strict=false;
if(fits<2){trials.push({combo:c,state,acceptActions});return won();}
}
if(couple){
const seeds=couple();
if((!initial||metalTail&&solverGoldFound())&&[...seeds.values()].every(v=>v===false)){if(solverGoldFound())return false;trials.push({combo:c,state,acceptActions});return won();}
state.seeds=seeds;
}
}
const lead=shut&&g&&!below&&solverIndicesOf(c,v=>v.id===SKILL_ID.おうえん).filter(i=>i<SOLVER_ROUND_SIZE);
const race=lead&&solverRaceMulIndex(c,true),flag=lead&&(!lead.length||lead.length===1&&!lead[0]&&two&&!c.slice(1,SOLVER_ROUND_SIZE).some(v=>v.id===SKILL_ID.ザラキーマ))&&(two?0:c.length)+'|'+(c[c.length-1].id===SKILL_ID.みのがす)+'|'+(race>=0&&race<SOLVER_ROUND_SIZE?race:-1);
let decay=0;
if(flag){solverComboActionSignature(c,true);for(let i=0;i<c.length;i++)if(atkDecay(lookupSkill(c[i].id)))decay|=1<<i;}
const hit=flag&&!initial&&solverShutHit(shut.get(flag),c,decay,neutralMemo);
if(hit){if(!solverGoldFound())trials.push({combo:c,state,acceptActions,...(hit>0?{flag,decay,lead:lead.length,shut:hit}:{})});return won();}
const p=proofSeen=verify(c,acceptActions,state,neutralMemo);
if(flag&&!p&&state.shut)solverShutNote(context,flag,c,state,decay,lead.length,0);
return won();
};
const prove=(c,acceptActions,initial=false)=>{
if(initial||!solverGoldFound()||!acceptActions&&c.every((v,i)=>v===e.combo[i]))return proveBody(c,acceptActions,initial);
const okey=solverComboActionSignature(c,true)+'|'+(acceptActions?acceptActions.name:'')+(below?'B':'')+(orange?'O':'')+(_solverSearchLimited?'L':''),known=seenOrders.get(okey);
if(known!==undefined){
if(known===0)return false;
if(known===2)trials.push({combo:c,state:{},acceptActions});
else if(known!==1){
if(known.inc)_solverSearchIncomplete=true;
if(known.lim)_solverSearchLimited=true;
if(known.trial)trials.push({...known.trial,combo:c,state:{}});
if(!known.r)return false;
}
return won();
}
const inc=_solverSearchIncomplete,lim=_solverSearchLimited,n=trials.length;
proofSeen=null;
const r=proveBody(c,acceptActions,initial);
if(!proofSeen&&!inc&&trials.length<=n+1){
let trial=null;
if(trials.length>n){const{combo,state,...rest}=trials[n];trial=rest;}
const raised=_solverSearchIncomplete||!lim&&_solverSearchLimited,bare=trial&&Object.keys(trial).length===1&&trial.acceptActions===acceptActions;
seenOrders.set(okey,!raised&&(!trial||bare)?(trial?2:r===false?0:1):{r:r!==false,trial,inc:_solverSearchIncomplete,lim:!lim&&_solverSearchLimited});
}
return r;
};
return{prove,neutralMemo,remaining:()=>{
if(!roomForOrders||orders&&plain&&two&&!below&&!(windowOK(e.combo,-1,true,2)>(solverGoldFound()?1:0)))return false;
if(metalTail&&two&&solverGoldFound()&&!form().eggs&&!windowOK(e.combo,-1,false,true))return false;
return longProof&&plain&&mercyAt<0&&solverGoldFound()&&!form().eggs&&!form().fEls?fieldProof:null;
}};
});
}
}
function solverCompactTrials(e,trials){
for(let i=0;i<trials.length;i++){
const trial=trials[i],c=trial.combo,s=trial.state;
if(trial.flag||c.length!==e.combo.length||c.length>8||trial.acceptActions&&trial.acceptActions!==solverMercyChipPrefixOK)continue;
let packed=0;
for(let j=0;j<c.length;j++){
const slot=e.combo.indexOf(c[j]);
if(slot<0){packed=-1;break;}
packed|=slot<<(j*3);
}
if(packed>=0)trials[i]=packed|(+!!trial.acceptActions<<24)|(+!!s.done<<25)|(+!!s.fixed<<26)|(+!!s.priorityBlocked<<27)|((s.tailRank||0)<<28)|(+!!s.maybeOrange<<30);
}
}
function solverTrialState(context,work,trial,low){
const packed=typeof trial==='number',source=work.gold.combo;
const combo=packed?source.map((v,j)=>source[trial>>>(j*3)&7]):trial.combo;
const state=packed?{done:!!(trial&33554432),fixed:!!(trial&67108864),priorityBlocked:!!(trial&134217728),tailRank:trial>>>28&3||undefined,maybeOrange:!!(trial&1073741824)}:trial.state;
const accept=packed?trial&16777216?solverMercyChipPrefixOK:undefined:trial.acceptActions;
const flag=!packed&&trial.flag&&(low?'B':'O')+trial.flag;
return{combo,state,acceptActions:accept,flag,done:state.done,blocked:flag&&solverShutHit(context.offShut.get(flag),combo,trial.decay)};
}
function solverPendingTrial(trial,state){
return typeof trial==='number'?(trial&~33554432)|(+!!state.done<<25)|(+!!state.maybeOrange<<30):trial;
}
function solverSaveOrders({singleNonMetal,_offProofs},key,below,e,route,won,found,trials){
if(route&&route.neutralMemo){route.neutralMemo.prefix=null;route.neutralMemo.layouts=null;}
if(won()||solverGoldFound()&&!below)trials.length=0;
else solverCompactTrials(e,trials);
const work={gold:found,trials};
if(singleNonMetal&&below)work.below=true;
_offProofs.set(key,work);
}
function solverRetryOrders(context,work,low){
const{_offTargets,hexId,bat}=context;
let kept=0;
for(const trial of work.trials){
const item=solverTrialState(context,work,trial,low);
const{combo,state,acceptActions:accept}=item;
if(!item.blocked){
const p=findSolverConditionProof(combo,_offTargets,hexId,bat,accept,low,state);
if(item.flag&&!p&&state.shut&&!state.cover&&!item.done)solverShutNote(context,item.flag,combo,state,trial.decay,trial.lead,low?trial.shut:0);
if(p){work[low?'gold':'orange']={combo,proof:p,kills:work.gold.kills,state};break;}
}
if(low&&state.tailRank!==0&&(!state.done||state.maybeOrange))work.trials[kept++]=solverPendingTrial(trial,state);
}
work.trials.length=kept;
}
function solverContinueProof(context,e,orange,peek,below){
const key=e.offKey||(e.offKey=solverComboActionSignature(e.combo));
const{bat,T,_offProofs}=context,g=_solverGoldState;
const longProof=!!g&&(g.longProof===undefined?(g.longProof=solverLongBat(T,bat)):g.longProof);
let work=_offProofs.get(key),tag,received=false;
if(!work&&(!context.remote||!(context.clearance&&context.clearance.has(e.combo))&&
(solverFieldMetal?context.isMetal&&e.combo.some(v=>v.metalFirst):longProof&&e.combo.length>SOLVER_ROUND_SIZE))){
const failed=solverScreenOrders(context,e,orange,key,longProof,below);
if(failed)return failed;
work=_offProofs.get(key);
}
const due=work&&!work.gold.proof&&(orange?!('orange'in work):below&&!work.below);
if(context.remote){
tag=solverProofTag('P',orange?'1':'');
if(!work||due){
const ask=work||{remote:context.remote,key,combo:e.combo,hist:[],handles:{}},local=!peek||(work?work.self:context.stop&&context.stop.on||!(solverProof.idle>0));
if(work&&!work.trials){
if(peek)return true;
if(orange)work.orange=work.gold;else work.below=true;
return work.gold;
}
const got=solverProofAsk(ask,tag,local,peek);
if(!got)return;
if(peek)return true;
if(!work){_offProofs.set(key,work=ask);work.self=!!got.self;}
const take=(f,which)=>f&&{combo:f.combo||e.combo,proof:f.proof,kills:new Set(f.kills),state:f.proof&&Object.assign(work.handles[which]||(work.handles[which]={work,which}),{carry:f.carry})};
work.gold=take(got.gold,'g');if(got.orange)work.orange=take(got.orange,'o');work.below=got.below;work.trials=got.trials;
if(got.noted&&!g.gold){solverNoteGold('gold');g.goldAt=below?'B':'A';}
received=true;
}else if(peek)return true;
}else if(due){
if(orange)work.orange={combo:e.combo,proof:null,kills:work.gold.kills};
else work.below=true;
solverRetryOrders(context,work,!orange);
}
if(!received&&solverGoldFound()&&(work.below||work.gold.proof||!below)){
if(!context.remote)work.trials=[];
else if(work.trials){work.trials=0;work.hist=work.hist.concat(tag);}
}
return!orange||work.gold.proof?work.gold:work.orange;
}
function solverSplitConstraint(run,constraints,limits,box,find,copyBox){
let options;
const at=constraints.findIndex(c=>c.any&&(options=c.any.filter(o=>limits(o,box))).length>1);
if(at<0)return;
const c=constraints[at],open=options.map(()=>true),done=new Set(),dones=options.map(()=>new Set());
for(let size=4096;;size*=2){
for(let i=-1;i<options.length;i++){
const whole=i<0;
if(!whole&&!open[i])continue;
if(run.nodes>=run.limit){run.over=true;return null;}
if(!whole)constraints[at]=options[i];
const sub={nodes:run.nodes,path:whole?run.path:[],cut:-1,reach:run.reach,limit:Math.min(run.nodes+(whole?size:size>>3),run.limit),plain:true,done:whole?done:dones[i]};
const hit=find(whole?box:copyBox(box),sub);
if(!whole)constraints[at]=c;
run.nodes=sub.nodes;
if(hit)return hit;
if(sub.over)continue;
if(whole){run.cut=sub.cut<run.path.length?sub.cut:-1;return null;}
open[i]=false;
}
if(!open.some(x=>x)){run.cut=-1;return null;}
}
}
function solverSavedChipRank(e,rank){return e.ruleChip===undefined?e.ruleChip=rank():e.ruleChip;}
function solverReleaseEstimates(raceMulQueue){
const estimates=_solverGoldState&&_solverGoldState.estimates;
if(!estimates)return;
for(const k in estimates)estimates[k].clear();
raceMulQueue.seen.clear();
}
function solverCandidateGroups(context,raw){
const{useStats,multiPlayer,singleNonMetal,hexId,assignmentSearch}=context;
if(singleNonMetal&&!useStats){
if(!context.clusters){
const byKey=new Map(),memo=new Map(),hp=monHpMin(context.mon.s[0]);
const two=raw.length&&raw[0].length>SOLVER_ROUND_SIZE,cache=two&&(context.ruleTop.singleHits||(context.ruleTop.singleHits=new Map()));
if(two)context.endings=(c,loose)=>solverFinisherMask(context,c,loose,loose?v=>memo.get(v):v=>cache.get(_solverVariantSegs.get(v).id));
for(const c of raw){
let moves=0,sum=0,top=0,least=0,lo=5242879;
for(const v of c){
let f=memo.get(v);
if(!f){
const forms=[v];
f={r:5242879,chip:Infinity,low:Infinity,cost:Infinity,gap:Infinity,head:Infinity,peak:0,last:true,hits:SolverActionGate.hits(v)};
if(v.at>0&&!v.needle&&(!v.equip||WEAPON_META[v.equip]&&WEAPON_META[v.equip].generic))for(const kind of['plain','multiplier'])for(const o of getSkillEquipOpts(v.id,hexId,kind))forms.push({...v,...o});
for(const u of forms){
f.r=Math.min(f.r,solverOrder.rank(u,hexId,null,false,false));
f.chip=Math.min(f.chip,solverMinimumDamageBound(u,hexId,null,undefined,true).chip);
f.low=Math.min(f.low,solverMinimumDamageBound(u,hexId,null,undefined,false).chip);
if(!two||!(u.at>0)||isSolverNonDamageRemoval(u))continue;
const id=solverSavedVariant(u,true);
let row=cache.get(id);
if(!row){
cache.set(id,row=solverFinisherDamage(u,hexId,hp));
}
f.cost=Math.min(f.cost,row.cost);f.gap=Math.min(f.gap,row.gap);f.head=Math.min(f.head,row.head);f.peak=Math.max(f.peak,row.peak);f.last=f.last&&row.last;
}
memo.set(v,f);
}
sum+=f.chip;if(f.chip>top)top=f.chip;least+=f.low;
}
for(const v of c){
if(!(v.at>0)&&!isSolverNonDamageRemoval(v))continue;
moves++;
const f=memo.get(v);
if(f.r<lo&&least-f.low<hp)lo=f.r;
}
const lb=moves*268435456+c.length*16777216+(c.length===1?0:lo),key=solverOrder.cluster(c);
let cluster=byKey.get(key);
if(!cluster)byKey.set(key,cluster={key,lb,live:[],dead:[],held:[],liveLB:Infinity});
else if(lb<cluster.lb)cluster.lb=lb;
if(sum-top>=hp)cluster.dead.push(c);
else{cluster.live.push(c);if(lb<cluster.liveLB)cluster.liveLB=lb;}
}
const all=Array.from(byKey.values());
context.clusterOf=byKey;context.cluster=0;
context.clusters=all.filter(c=>c.live.length).sort((a,b)=>a.liveLB-b.liveLB);
context.clustersB=all.sort((a,b)=>a.lb-b.lb);
}
const clusters=context.below?context.clustersB:context.clusters;
raw=[];context.held=[];
while(context.cluster<clusters.length&&raw.length<4096){
const cluster=clusters[context.cluster++];
if(context.only&&!context.only.has(cluster.key))continue;
for(const c of cluster.live)raw.push(c);
cluster.live=[];
if(context.below){for(const c of cluster.dead)raw.push(c);for(const i of cluster.held)context.held.push(i);cluster.dead=cluster.held=null;}
}
context.nextLB=context.cluster<clusters.length?context.below?clusters[context.cluster].lb:clusters[context.cluster].liveLB:null;
if(context.endings)solverKeep(raw,c=>context.endings(c,true)!==0);
}
const grouped=useStats&&(context.isMetal&&context.band||!solverFieldMetal&&context.planType==='mercy_first'&&raw.length>4096&&raw[0].length>SOLVER_ROUND_SIZE);
if(grouped){
if(!context.band)context.band=SOLVER_SHOW_MAX;
solverKeep(raw,c=>{
if(solverGoldFound()&&c.finishRank!==undefined||!solverPartyCannotClear(c,assignmentSearch,1,null,'rank'))return true;
if(solverGoldFound())return false;
c.finishRank=Infinity;
return true;
});
}else if(useStats&&singleNonMetal)solverKeep(raw,c=>c.length%SOLVER_ROUND_SIZE||!solverPartyCannotClear(c,assignmentSearch,1,null,true));
if(!useStats&&!solverFieldMetal&&context.planType==='kill_all'&&context.T>1&&context._offTargets.length===1&&raw.length&&raw[0].length<=SOLVER_ROUND_SIZE){
const costs=new Map();
solverKeep(raw,c=>solverCertainEarlyClear(c,context._offTargets,0,undefined,null,costs)<0);
}
return{raw,grouped};
}
function solverQueueBands(context,combos,grouped){
const{useStats,hexId,assignmentSearch}=context,facts=assignmentSearch.forms;
const groups=context._offTargets,one=context.band&&!useStats&&!solverFieldMetal&&context.walk.onlyMain;
let costs,finishers;
if(one){
const field=solverStructureStep(groups,true),{transitions,masks:fields}=field,full=(1<<context.T)-1,targets=fields[full];
costs=new Map();finishers=new WeakMap();
const room=targets.reduce((s,t)=>s+t.hpLow-1,0);
let kept=0;
outer:for(const c of combos){
let finish,possible=false;
let before=0,after=0,damage=0,largest=0,total=0,main=0,most=0;
for(const v of c){
if(!(v.at>0))continue;
total+=v.at;
let q=costs.get(v);
if(!q){
q={before:false,after:false,finish:false,cost:Infinity,main:Infinity};
const forms=[v];
if(!v.needle&&(!v.equip||WEAPON_META[v.equip]&&WEAPON_META[v.equip].generic))for(const o of getSkillEquipOpts(v.id,hexId,'multiplier'))forms.push({...v,...o});
for(const form of forms){
const id=solverSavedVariant(form,true),key='1||1|'+id;
let states=transitions.get(key);
if(!states){states=solverMaskHits([form],0,[id],1,null,targets,fields,false,true);transitions.set(key,states);}
for(const mask of[full,1])for(const edge of states[mask]){
const d=edge.damage[0];
if(mask===1&&d&&d.head<targets[0].hpLow)q.finish=true;
if(v.earlyKill||edge.random)continue;
let cost=0,ok=true;
for(let t=0;t<targets.length;t++)if(edge.hit>>t&1){
const chip=edge.damage[t].chip;
if(chip>=targets[t].hpLow){ok=false;break;}
cost+=chip;
}
if(!ok)continue;
if(mask===full)q.before=true;else q.after=true;
q.cost=Math.min(q.cost,cost);q.main=Math.min(q.main,d?d.chip:0);
}
}
costs.set(v,q);
}
if(q.finish)possible=true;
if(!q.before&&!q.after){
if(finish||!q.finish)continue outer;
finish=v;
}else{
if(!q.after&&!q.finish)before++;
damage+=q.cost;main+=q.main;
if(q.finish){largest=Math.max(largest,q.cost);most=Math.max(most,q.main);}
}
if(!q.before)after++;
}
if(total===context.bat?after>=SOLVER_MAX_ACTIONS-SOLVER_ROUND_SIZE:before>=SOLVER_ROUND_SIZE)continue;
if(!possible||damage-(finish?0:largest)>room||main-(finish?0:most)>=targets[0].hpLow)continue;
if(finish)finishers.set(c,finish);
combos[kept++]=c;
}
combos.length=kept;
}
const ranks=new Map(),bands=new Map(),position=new WeakMap(),top=[],ids=new Map();
const rank=v=>{
let value=ranks.get(v);
if(value===undefined){
value=solverOrder.rank(v,hexId,null,false,true);
if(v.at>0&&!v.needle&&(!v.equip||WEAPON_META[v.equip]&&WEAPON_META[v.equip].generic))for(const o of getSkillEquipOpts(v.id,hexId,'multiplier'))value=Math.min(value,solverOrder.rank({...v,...o},hexId,null,false,true));
ranks.set(v,value);
}
return value;
};
for(let i=0;i<combos.length;i++){
const c=combos[i],finish=one&&finishers.get(c);
const list=solverMapEntry(bands,useStats&&!context.isMetal?solverOrder.cluster(c):solverPlanIdentityKey(c,true)[0],()=>Object.assign([],{lb:Infinity,best:Infinity}));
if(grouped)c.sourceIndex=i;else position.set(c,i);
if(c.finishRank!==undefined)list.lb=Math.min(list.lb,c.finishRank);
else if(finish)list.lb=Math.min(list.lb,rank(finish));
else for(const v of c)if(v.at>0&&(!one||costs.get(v).finish))list.lb=Math.min(list.lb,rank(v));
list.push(c);
}
context.queues=Array.from(bands.values()).sort((a,b)=>a[0].length-b[0].length||a.lb-b.lb);
context.position=position;
context.size=combos.length*(grouped?SOLVER_MAX_ACTIONS+1:1);
if(grouped)combos.length=0;
context.edge=Infinity;
context.secure=(entry,found)=>{
const proof=found&&(useStats?found.battleProof:found.proof);
if(!proof||proof.rating!=='gold')return;
const c=found.combo,queue=context.queues[context.qi];
const end=solverFinalActionIndex(c,true,true),score=c.length*16777216+(end===undefined?5242879:solverOrder.rank(c[end],hexId,useStats?context.chars:null,false,true));
queue.best=Math.min(queue.best,score);
entry.solved=true;
if(proof.fallbackKind||!context.isMetal&&solverMainKillRivals(c,context.bat,context.T,context.walk.onlyMain))return;
if(solverGenericSwapKey(context,entry.combo).parts.length&&(useStats||!context.isMetal||solverComboFacts(entry.combo,facts).slots.some(i=>{
const v=entry.combo[i];
return!weaponMetaValue(v.equip,'falcon')||v.hits<=getHits(lookupSkill(v.id),false);
})))return;
const key=solverPlanIdentityKey(c)[0];
const prior=ids.get(key);
if(prior<=score)return;
if(prior!==undefined){const at=top.indexOf(prior);if(at>=0)top.splice(at,1);}
ids.set(key,score);
let i=top.length;
while(i&&top[i-1]>score)i--;
if(i<context.band){top.splice(i,0,score);if(top.length>context.band)top.pop();if(top.length===context.band)context.edge=top[top.length-1];}
};
}
function solverCandidateBand(context,queue){
const{queues,assignmentSearch,filtered,hexId}=context;
if(queue[0].length*16777216+queue.lb>context.edge)return null;
if(!context.useStats)return queue;
if(queue.lb===Infinity&&solverGoldFound())return null;
if(solverGoldFound())solverKeep(queue,c=>c.finishRank!==Infinity);
context.begin=filtered.length;
queue=context.combos=queues[context.qi]=expandComboEquipVariants(queue,hexId);
for(const c of queue){
const n=solverComboFacts(c,assignmentSearch.forms).slots.length;
context.position.set(c,c.sourceIndex+n*(context.size/(SOLVER_MAX_ACTIONS+1)));
}
queue.sort(solverOrder.slots(assignmentSearch.forms));
queue.best=Infinity;
return queue;
}
function solverProofWaiting(context,args,orange,e,order,next,stop=context.stop,count){
if(orange||stop&&stop.on)return true;
if(e)count=e.genericSwap.parts.length;
let k=Math.max(next+1,args.ahead||0);
for(;k<order.length;k++){
const row=e?args.filtered[order[k]]:null,swap=row?row.genericSwap:solverGenericSwapKey(context,order[k]);
if(swap.parts.length!==count)break;
if(solverProof.inbox.size>=solverProof.width){solverProof.more=true;args.ahead=k;return true;}
if(solverGenericSwapRank(swap,e?args.ranks:context._offRanks)!==2)solverOffProve(context,row||{combo:order[k]},orange,true);
}
args.ahead=k;solverProof.more=false;
return true;
}
function solverPrefetchCandidates(context,queue,stop){
const c=queue[context.ci],swap=solverGenericSwapKey(context,c);
return solverGenericSwapRank(swap,context._offRanks)!==2&&solverOffProve(context,{combo:c},undefined,true)===undefined&&solverProofWaiting(context,context,undefined,null,queue,context.ci,stop,swap.parts.length);
}
function solverBandPosition(context,c,queue,end,before){
const{useStats,filtered}=context;
const pos=context.position.get(c);
for(let k=end;k<queue.length;k++)context.position.set(queue[k],pos+context.size);
for(let k=before;k<filtered.length;k++){const row=filtered[k];row.position=pos;row.band=context.qi;if(useStats)context.secure(row,row);}
}
function solverReleaseBand(context){
const{filtered,assignmentSearch,raceMulQueue,queues}=context;
const gold=solverGoldFound();
let kept=gold&&!context.settled?0:context.begin;
for(let i=kept;i<filtered.length;i++){
const row=filtered[i];
if(!row.battleProof&&(gold||!row.resume))continue;
row.pendingOrders=null;
if(gold)row.resume=null;
filtered[kept++]=row;
}
context.settled=gold;
filtered.length=context.improveIndex=kept;
assignmentSearch.byTension.clear();
if(assignmentSearch.finisherPlans)assignmentSearch.finisherPlans.clear();
context.mercyTrials.clear();
raceMulQueue.seen.clear();
queues[context.qi]=null;
}
function solverMergeBands(context){
const{useStats,filtered}=context;
context.position=context.secure=null;
if(!useStats)solverKeep(filtered,e=>!context.isMetal&&e.combo.length<SOLVER_MAX_ACTIONS&&context.planType==='kill_all'||context.queues[e.band].best<=context.edge);
filtered.sort((a,b)=>a.position-b.position);
if(!useStats){
const bases=filtered.slice();
filtered.length=0;
for(const e of bases){
if(e.solved)filtered.push(e);
else if(e.boost)evaluateSolverCandidate(e.combo,context,true);
}
}
}
function solverProofSetup(args,context){
args.groupLow=new Map();args.top=context.ruleTop.top;args.group=null;args.groupUB=null;args.groupExact=true;args.defer=new Map();args.chips=new Map();args.memo=[new Map(),new Map()];
}
function solverProofRanks(args,context,fresh,start,hp){
const{filtered}=args;
const chips=args.chips,low=args.groupLow,key=new Map(),pos=new Map(),rule=context.ruleTop;
let least;
const chip=v=>{let c=chips.get(v);if(!c)chips.set(v,c=[solverMinimumDamageBound(v,context.hexId,null,undefined,true).chip,solverMinimumDamageBound(v,context.hexId,null,undefined,false).chip]);least+=c[1];return c[0];};
for(const i of fresh){
if(i<start)continue;
const e=filtered[i];
let moves=0,lo=5242879,hi=-1;
least=0;
e.floorDead=!solverPriorityFloor(e.combo,hp,chip);
for(const v of e.combo){
if(!(v.at>0)&&!isSolverNonDamageRemoval(v))continue;
moves++;
if(least-chips.get(v)[1]>=hp)continue;
const memo=args.memo[+!!e.floorDead];let r=memo.get(v);
if(r===undefined)memo.set(v,r=solverOrder.rank(v,context.hexId,null,e.floorDead,false));
if(r<lo)lo=r;
if(r<4194304&&r>hi)hi=r;
}
const base=moves*268435456+e.combo.length*16777216,one=e.combo.length===1;
e.ruleLB=base+(one?0:lo);
e.ruleUB=base+(one?16777215:hi<0?5242879:hi);
const id=solverPlanIdentityKey(e.combo)[0],at=solverOrder.cluster(e.combo);
e.ruleGroup=id;e.ruleCluster=context.clusterOf.get(at);rule.cluster.set(id,at);
const g=low.get(id),r=rule.low.get(id);
if(!(g<=e.ruleLB))low.set(id,e.ruleLB);
if(!(r<=e.ruleLB))rule.low.set(id,e.ruleLB);
}
fresh.forEach((i,k)=>{const id=filtered[i].ruleGroup;if(!key.has(id))key.set(id,k);pos.set(i,k);});
fresh.sort((i,j)=>{const a=filtered[i].ruleGroup,b=filtered[j].ruleGroup;return a===b?pos.get(i)-pos.get(j):low.get(a)-low.get(b)||key.get(a)-key.get(b);});
let rest=null;
for(let k=fresh.length-1;k>=0;k--){const e=filtered[fresh[k]];if(k===fresh.length-1||filtered[fresh[k+1]].ruleGroup!==e.ruleGroup||e.ruleLB<rest)rest=e.ruleLB;e.ruleRest=rest;}
}
function solverProofWindow(args,context,orange){
const{filtered,top}=args,rule=context.ruleTop;
const close=()=>{
const ub=args.groupUB;
if(ub!==null){
let g=rule.keys.get(args.group);
if(!g)rule.keys.set(args.group,g={id:args.group,key:ub,exact:args.groupExact});
else{g.exact=g.exact&&args.groupExact;if(ub<g.key)g.key=ub;}
const at=top.indexOf(g);
if(at>=0)top.splice(at,1);
let k=top.length;while(k>0&&top[k-1].key>g.key)k--;
if(k<SOLVER_SHOW_MAX){top.splice(k,0,g);if(top.length>SOLVER_SHOW_MAX)top.pop();}
}
args.group=null;args.groupUB=null;args.groupExact=true;
};
const full=lb=>top.length>=SOLVER_SHOW_MAX&&top[SOLVER_SHOW_MAX-1].key<lb;
return{
skip(e,next,order){
if(top&&!orange&&args.fill&&!args.shown.has(e.ruleGroup)){args.next=next+1;return true;}
if(top&&!orange&&!args.fill){
if(e.ruleGroup!==args.group){
close();
args.group=e.ruleGroup;
if(full(args.groupLow.get(e.ruleGroup))&&(!context.nextLB||full(context.nextLB))){args.cutAt=next;args.next=order.length;args.cut=true;return true;}
}else if(args.groupUB!==null&&args.groupUB<e.ruleRest){
const rest=[];
while(next<order.length&&filtered[order[next]].ruleGroup===e.ruleGroup)rest.push(order[next++]);
args.defer.set(e.ruleGroup,rest);args.next=next;return true;
}
}
},
note(e,found,proof,rank){
if(top&&!orange&&!args.fill&&rank===2){
const fin=found.combo[proof.finIdx],memo=args.memo[+!!e.floorDead];let ub=e.ruleUB;
if(fin&&!found.combo.some(v=>isSolverNonDamageRemoval(v))){let r=memo.get(fin);if(r===undefined)memo.set(fin,r=solverOrder.rank(fin,context.hexId,null,e.floorDead,false));ub=ub-ub%16777216+r;}else args.groupExact=false;
if(args.groupUB===null||ub<args.groupUB)args.groupUB=ub;
}
},
finish(){
if(!top||orange)return;
close();
if(context.done!==false){
const clusters=context.below?context.clustersB:context.clusters;
if(!args.fill){
if(!args.cut&&context.nextLB&&full(context.nextLB))args.cut=true;
if(args.cut||!context.nextLB){
if(args.hold)return;
const edge=top.length>=SOLVER_SHOW_MAX?top[SOLVER_SHOW_MAX-1].key:null,shown=args.shown=new Set(),near=new Set(),end=args.order.length;
for(const g of rule.keys.values())if(edge===null||(g.exact?g.key:rule.low.get(g.id))<=edge){shown.add(g.id);near.add(rule.cluster.get(g.id));}
args.fill=true;
for(const id of shown){const rest=args.defer.get(id);if(rest)for(const i of rest)args.order.push(i);}
if(args.cutAt!==undefined)for(let k=args.cutAt;k<end;k++)if(shown.has(filtered[args.order[k]].ruleGroup))args.order.push(args.order[k]);
args.defer.clear();
if(!clusters||!(context.cluster<clusters.length))return null;
context.only=near;
}
}else if(!context.only)return;
else if(!(context.cluster<clusters.length)){context.only=null;return;}
context.done=false;context.queues=null;
}
return evaluateSolverCandidates(context)||proveSolverEntries(args,context);
}
};
}
function solverCarryDetail(context,e,found){
if(found.state.work||!context.singleNonMetal&&found.combo.length<=SOLVER_ROUND_SIZE)return;
const carry=solverCarryOf(found);
if(carry)found.state={work:{remote:context.detail,key:e.offKey||solverComboActionSignature(e.combo),combo:e.combo,hist:[],self:true},which:'g',carry};
}
function solverLayerBand(context,combos,walk,depth,secured){
const{singleNonMetal,metalFallback,useStats}=context;
return!singleNonMetal&&combos.length>SOLVER_SHOW_MAX&&solverGoldFound()&&(walk.planType==='kill_all'?depth&&metalFallback||!useStats&&combos.some(c=>c.finishRank!==undefined):!useStats&&depth&&walk.planType==='mercy_first')?SOLVER_SHOW_MAX-(secured?secured.size:0):0;
}
function solverPlanSpeed(context,mode,g){
const{useStats,hexId,_offTargets:targets,monGroups,isMetal,singleNonMetal,T,walk,planType,bat,assignmentSearch}=context;
if(!useStats&&singleNonMetal&&!g.estimates)g.estimates=solverEstimates();
assignmentSearch.lone=context.canFilter&&T===1;
assignmentSearch.forms=new WeakMap();assignmentSearch.byTension=new Map();
Object.assign(context,{mercyTrials:new Map(),genericSwapOf:new WeakMap(),_offProofs:new Map(),ruleTop:singleNonMetal&&!useStats?{top:[],keys:new Map(),low:new Map(),cluster:new Map()}:null,remote:solverProof&&!useStats&&(!isMetal||planType!=='mercy_first'||solverProof.idle>0)?{id:solverProof.base+':'+mode,spec:{ctx:{bat,hexId,isMetal,T,_offTargets:targets,singleNonMetal,walk,planType,mode},build:solverApplyBuildContext(),hex:(monGroups[0]||{}).hex,estimates:!!g.estimates}}:null});
if(context.remote&&(singleNonMetal||planType==='kill_mercy_clear'&&targets.length===1&&!solverFieldMetal&&!solverLongBat(T,bat))){context.detail=context.remote;context.remote=null;}
}
function solverResumePoint(finish,stop,current,g){
_solverResume={finish,stop,options:current.build,gold:g,flags:[_solverSearchIncomplete,_solverSearchLimited],cache:_solverDmgCache,build:solverApplyBuildContext(),fallback:window._solverFallback,needsKillAll:window._solverNeedsKillAll&&{kind:window._solverNeedsKillAll.kind,stage:window._solverNeedsKillAll.stage},solvable:window._solverSolvable};
}
let _solverResumeStore,solverProofRuns,solverProveStores,solverShardSpec;
function solverInitWorkerCaches(){_solverResumeStore=new Map();solverProofRuns=new Map();solverProveStores=new Map();}
function solverWorkerState(m,inbox){
if(m.type==='solveScreen')return m.checks.map(check=>{
if(!check)return null;
const{render,chars,size}=check;
if(solverBatUnreachable(render,chars))return-1;
return+(!chars&&solverAllowsRound2(render.mapDeft,render.canRound2)&&solverLongBat(size,render.bat));
});
solverShardSpec='spec'in m?m.spec||solverShardSpec:null;
solverProof=m.proveKey?{base:m.proveKey,width:m.proveWidth||2,need:[],wanted:new Set(),inbox:inbox||new Map(),learned:[]}:null;
return solverShardSpec;
}
function solverProofStep(t,st,k,n,tag){
const[kind,g,b,o,x]=tag.split('|'),H=k.gold;_solverGoldState=H;if(g!=='0'&&!H.gold){H.below=g==='B';solverNoteGold('gold');}
const was=H.gold;
H.below=b==='1';H.orange=o==='1';
_solverSearchIncomplete=false;_solverSearchLimited=false;raceMulKills=null;
const step=k.hist.push(tag)-1;
if(kind==='P'){
solverOffProve(st.ctx,k.e,!!x);
const work=st.ctx._offProofs.get(t.key),pack=f=>{
if(!f)return f;
const p=f.proof,proof=p&&st.ctx.T>1&&!st.ctx.isMetal?{rating:p.rating,assign:p.assign,eggAssign:p.eggAssign,fallbackKind:p.fallbackKind}:p;
return{combo:p&&f.combo!==k.e.combo?f.combo:undefined,proof,kills:f.kills?[...f.kills]:[],carry:p&&solverCarryOf(f)};
};
if(t.confirmed&&step===n&&(t.confirmed!=='B'||work.below))work.trials.length=0;
return k.res[step]={gold:pack(work.gold),orange:pack(work.orange),below:!!work.below,trials:work.trials.length,noted:H.gold&&!was,...solverSearchFlags()};
}
let fin=k.fin.get(x);
if(!fin){const work=st.ctx._offProofs.get(t.key),found=x==='o'?work.orange:work.gold;fin={combo:found.combo,conditionState:found.state};k.fin.set(x,fin);}
finalizeSolverConditionProof(fin,st.ctx._offTargets,st.ctx.hexId,st.ctx.bat,kind==='O');
return k.res[step]={proof:fin.conditionProof,cleared:!fin.conditionState,...solverSearchFlags()};
}
function solverProveTask(t,chars,cache){
let st=solverProveStores.get(t.ctx);
if(!st){
const base=t.ctx.slice(0,t.ctx.lastIndexOf(':')),spec=t.spec.ctx;
let field;
for(const prior of solverProveStores.values())if(prior.base===base){field=prior;break;}
const ctx={...spec,_offTargets:field?field.ctx._offTargets:spec._offTargets,dispatched:true,mon:MONSTER_DB[spec.hexId]||null,_offProofs:new Map(),mercyTrials:new Map(),shutLog:[]};
st={base,ctx,build:t.spec.build,cache:field&&field.cache,keys:new Map(),shared:field?field.shared:Object.assign({simFields:new WeakMap(),damageOrders:new Map(),blockForms:new WeakMap()},t.spec.estimates?{estimates:solverEstimates()}:{})};
}
if(t.spec.ctx.planType==='kill_all'&&solverLongBat(t.spec.ctx.T,t.spec.ctx.bat))for(const[id,prior]of solverProveStores)if(prior.base!==st.base&&!prior.keys.size)solverProveStores.delete(id);
solverCachePut(solverProveStores,t.ctx,st,32);
if(t.shut&&t.shut.length)solverShutApply(st.ctx,t.shut);
solverApplyBuildContext(st.build);
if(cache&&!st.cache)st.cache=cache;
if(st.cache)_solverDmgCache=st.cache;else{resetSolverDamageCache(false,chars,t.spec.hex);st.cache=_solverDmgCache;}
let k=st.keys.get(t.key);
const n=t.hist.length,same=k&&k.hist.every((tag,i)=>i>=n||tag===t.hist[i]);
if(same&&k.hist[n]===t.tag&&k.res[n])return Object.assign({id:t.id,learned:[]},k.res[n]);
if(!same||k.hist.length>n){
const c=t.carry,state=c&&{raw:c.raw,tension:c.tension,fEls:c.fEls,accept:c.mercy?solverMercyChipPrefixOK:undefined};
st.ctx._offProofs.delete(t.key);st.keys.set(t.key,k={e:{combo:k?k.e.combo:t.combo,offKey:t.key},hist:c?t.hist.slice():[],res:[],gold:Object.assign({gold:false,mode:st.ctx.mode,walk:st.ctx.walk},st.shared),fin:new Map(c?[[t.tag.split('|')[4],{combo:c.combo,conditionState:state}]]:[])});
}
while(k.hist.length<t.hist.length)solverProofStep(t,st,k,n,t.hist[k.hist.length]);
if(t.tag[0]!=='P'&&st.ctx.seenOrders)solverReleaseCandidates(st.ctx);
const r=solverProofStep(t,st,k,n,t.tag);
if(r.cleared||r.gold&&(r.gold.carry||r.orange&&r.orange.carry||!r.gold.proof&&!r.trials&&!(r.orange&&r.orange.proof))){st.keys.delete(t.key);st.ctx._offProofs.delete(t.key);if(!cache)r.released=true;}
return Object.assign({id:t.id,learned:st.ctx.shutLog.splice(0)},r);
}
function solverRestoreStep(m,live,idle,width,env){
if(solverProof){solverProof.width=Math.max(solverProof.width,width||0,(idle||0)+1);solverProof.idle=idle;solverProof.until=Date.now()+SOLVER_PROOF_SLICE;}
const kept=live||(m.resume?_solverResumeStore.get(m.resume):null);
if(!kept)return;
_solverResumeStore.delete(m.resume);
_solverGoldState=kept.gold;
[_solverSearchIncomplete,_solverSearchLimited]=kept.flags;
_solverDmgCache=kept.cache;solverApplyBuildContext(kept.build);
Object.assign(env,{_solverFallback:kept.fallback,_solverSolvable:live?kept.solvable:true,_solverNeedsKillAll:m.round2&&!live?null:kept.needsKillAll});
if(!live){
if(!m.round2)kept.stop.on=false;
else{
const payload=mergeSolverShardPayloads(kept.gold.shards,m.shards);
kept.gold.shards=null;
kept.options.prepared=payload;
solverSearchFlags(payload);
}
}
return kept;
}
function solverPauseStep(m,stopped,key,store,runs){
const gold=solverProof&&stopped&&stopped.gold,confirmed=gold&&gold.gold&&!gold.confirmed&&(gold.goldAt||(gold.below?'B':'A'));
if(confirmed)gold.confirmed=true;
if(solverProof&&(solverProof.need.length||solverProof.pause)){solverProof.live=stopped;return{type:'solveDone',needsProofs:solverProof.need,learned:solverProof.learned,waitAll:!!solverProof.settle&&!solverProof.deferred,confirmed,more:solverProof.more&&solverProof.inbox.size>=solverProof.width&&solverProof.inbox.size};}
const nextStage=window._solverNeedsKillAll;
if(nextStage){
const open=!solverBlockRuleEnabled()&&(nextStage.spec&&nextStage.spec.pruning||m.render.monGroups.every(g=>!(g.count>0)||MONSTER_DB[g.hex].s[4]>0));
nextStage.key=nextStage.kind+':'+nextStage.stage+(stopped&&stopped.gold.gold&&!stopped.gold.below?':gold':'')+(open?':open':'');
}
if(!stopped)return null;
store.set(key,Object.assign(stopped,{proveKey:m.proveKey}));
solverTrimCache(store,32,gone=>{if(gone.proveKey)runs.delete(gone.proveKey);});
return{resumeKey:key,confirmed};
}
function solverProofChain(m,runs,stores,solve){
let run=m.proveKey&&runs.get(m.proveKey),out,at=0;
if(m.rerun?!run&&m.restore:m.proveKey&&(!run||!m.resume)){
run={chain:m.restore||[],inbox:new Map()};
}
if(run)solverCachePut(runs,m.proveKey,run,32);
const step=(msg,live)=>solve(msg,run&&run.inbox,live,m.proveIdle,m.proveWidth);
if(m.rerun){
if(!run)throw new Error('Solver proof run lost');
if(m.inFlight)for(const id of m.inFlight)if(!run.inbox.has(id))run.inbox.set(id,null);
for(const r of m.proofs)if(!run.inbox.get(r.id))run.inbox.set(r.id,r);
for(const[ctx,events]of m.shut||[]){const st=stores.get(ctx);if(st)solverShutApply(st.ctx,events);}
at=run.live?run.live.at:0;
out=step(run.chain[at],run.live&&run.live.kept);
while(!out.needsProofs&&at<run.chain.length-1)out=step(run.chain[++at],null);
}else{
if(run)at=run.chain.push(m)-1;
out=step(m,null);
}
if(run&&!out.needsProofs&&!out.resumeKey)runs.delete(m.proveKey);
else if(run){
run.live=out.needsProofs&&solverProof.live?{at,kept:solverProof.live}:null;
if(!out.needsProofs){
run.chain.length=0;
for(const[id,item]of run.inbox)if(!item)run.inbox.delete(id);
}
}
if(out.needsProofs&&!(run&&run.live))out.waitAll=true;
return out;
}
function solverDropProofs(m,stores,runs,resumes){
if(m.confirmed){
for(const st of stores.values())if(st.base===m.confirmed){
for(const key of st.keys.keys()){
const work=st.ctx._offProofs.get(key);
if(work&&(!m.below||work.below||work.gold.proof)){
if(!work.gold.proof&&!(work.orange&&work.orange.proof)){st.keys.delete(key);st.ctx._offProofs.delete(key);continue;}
work.trials.length=0;
}
}
}
return;
}
solverShardSpec=null;
const keys=new Set(m.keys);
for(const key of keys)runs.delete(key);
for(const[key,entry]of resumes)if(keys.has(key)||keys.has(entry.proveKey))resumes.delete(key);
let release=m.idle;
for(const[ctx,st]of stores)if(keys.has(st.base)){if(st.cache===_solverDmgCache)release=true;stores.delete(ctx);}
if(runs.size||stores.size||resumes.size){
if(!release)return;
for(const st of stores.values())if(st.cache===_solverDmgCache)return;
for(const kept of resumes.values())if(kept.cache===_solverDmgCache)return;
for(const run of runs.values())if(run.live&&run.live.kept.cache===_solverDmgCache)return;
}
resetSolverDamageCache();
}
if(solverFast)solverInitWorkerCaches();
function solverProveSelf(t){
const keep=[_solverGoldState,_solverSearchIncomplete,_solverSearchLimited,raceMulKills,_solverDmgCache,solverApplyBuildContext()];
try{const r=Object.assign(solverProveTask(t,readCharStatsFromDom(),_solverDmgCache),{self:true});if(r.learned.length)solverProof.learned.push([t.ctx,r.learned]);r.learned=[];return r;}
finally{[_solverGoldState,_solverSearchIncomplete,_solverSearchLimited,raceMulKills,_solverDmgCache]=keep;solverApplyBuildContext(keep[5]);}
}
function solverWorkerSpeed(m,setup,solve){
switch(m.type){
case'solveScreen':
return{type:'solveScreenDone',flags:solverWorkerState(m)};
case'solve':
try{
return solverProofChain(m,solverProofRuns,solverProveStores,(step,inbox,live,idle,width)=>solve(step,render=>{
solverWorkerState(step,inbox);
if(solverProof)solverProof.self=solverProveSelf;
const kept=solverRestoreStep(step,live,idle,width,window);
let html;
if(kept){
try{html=kept.finish()||'';}
catch(e){html=solverRenderFailed(e);}
finally{_solverGoldState=null;}
}else html=render();
const stopped=_solverResume,key=step.resumeKey||step.proveKey||'r2#'+step.solveId;
_solverResume=null;
const paused=solverPauseStep(step,stopped,key,_solverResumeStore,solverProofRuns);
if(paused&&paused.needsProofs)return paused;
const nextStage=window._solverNeedsKillAll;
window._solverNeedsKillAll=null;
return{html,...paused,...(nextStage?{shard:nextStage}:paused?{verdictOnly:true}:{})};
}));
}finally{solverProof=null;}
case'solveProve':
try{
setup(m);
solverWorkerState(m);
const out={type:'solveProveDone'},chars=m.chars||[];
if(m.batch)out.results=m.batch.map(t=>solverProveTask(t,chars));
else out.result=solverProveTask(m.task,chars);
return out;
}finally{_solverGoldState=null;}
case'solveProveDrop':
solverDropProofs(m,solverProveStores,solverProofRuns,_solverResumeStore);
return;
case'solveKmcShard':
case'solveKillAllShard':{
setup(m);
const spec=solverWorkerState(m);
resetSolverDamageCache(spec.useStats,m.chars||[],spec.fieldHexes[0]);
return{type:m.type+'Done',payload:buildSolverShardPayload(spec,m.roots)};
}
}
}
