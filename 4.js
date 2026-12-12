const TILE_SIZE=22;
const COLORS={
0:'#f5f0e0',
2:'#e8e0c8',
4:'#4c4',
5:'#f44',
6:'#ffd700',
8:'#ccd8c0'
};
const WALL_COLOR='#000';
const tileNames=[D01,D02,D03,D02,C11,C11,C15,null,D04];
const chestItemModes=[[1,'solo',STR_SOLO],[2,'party',STR_PARTY],[4,'ppap','PPAP']];
const floorGrid=new Path2D();
for(let p=0;p<=16*TILE_SIZE;p+=TILE_SIZE){
floorGrid.moveTo(p,0);
floorGrid.lineTo(p,16*TILE_SIZE);
floorGrid.moveTo(0,p);
floorGrid.lineTo(16*TILE_SIZE,p);
}
let mapData=null;
let activeFloor=0;
const floorViews=new Map();
const floorElist=[];
function calculate(){
const seedStr=uiVal('seed').trim();
const seed=parseInt(seedStr,16);
const rank=parseInt(uiVal('rank'));
if(isNaN(seed)||seed<0||seed>0x7FFF||!/^[0-9a-fA-F]{1,4}$/.test(seedStr)){
mapData=null;
renderResult(C17);
return;
}
if(mapData&&mapData.floorCount>0&&mapData.MapSeed===seed&&mapData.MapRank===rank){
switchFloor(0);
return;
}
const nextMap=new GrottoDetail();
nextMap.MapSeed=seed;
nextMap.MapRank=rank;
nextMap.calculateDetail();
mapData=nextMap;
activeFloor=0;
renderResult();
}
const MAP_DROP_SLOTS=Array.from({length:5},(_,bk)=>({gIdx:0,bk,rareThreshold:dropATThreshold(DEFAULT_RARE_RATE),normalThreshold:dropATThreshold(DEFAULT_NORMAL_RATE)}));
function calcR2N2(seed){
const result={r2:-1,r2_3:-1,n2:-1};
let rng=seed>>>0;
for(let start=1;start<=400;start++){
const{rareHits,normHits}=simulateDropSlots(rng,MAP_DROP_SLOTS,false);
if(result.r2===-1&&siMatchesPattern(rareHits,SI_PATTERN_INDICES.R2))result.r2=start;
if(result.r2_3===-1&&siMatchesPattern(rareHits,SI_PATTERN_INDICES.R2_3))result.r2_3=start;
if(result.n2===-1&&siMatchesPattern(normHits,SI_PATTERN_INDICES.N2))result.n2=start;
if(result.r2!==-1&&result.r2_3!==-1&&result.n2!==-1)break;
rng=lcg(rng);
}
return result;
}
function renderResult(errorMessage=C18){
for(const{canvas}of floorViews.values())canvas.width=0;
floorViews.clear();
floorElist.length=0;
const el=byId('map_summary');
const hasMap=!!(mapData&&mapData.floorCount>0);
byId('map_box_label').textContent=hasMap?C08:'';
for(const id of['map_box_label','map_box_total'])byId(id).style.display=hasMap?'':'none';
if(!hasMap){
el.innerHTML='<div class="error" data-i18n="'+(errorMessage===C17?'C17':'C18')+'">'+errorMessage+'</div>';
byId('map_box_counts').innerHTML='';
byId('map_box_total').textContent='';
byId('map_floors').innerHTML='';
return;
}
const seedHex=hex4(mapData.MapSeed);
const rStr=hex2(mapData.MapRank);
const locData=calcLocations(mapData.MapSeed,rStr);
let locHtmlString;
if(locData.outputOrder.length>0){
const locStrings=locData.outputOrder.map(item=>{
if(item.timer===QUEST015)return`<span style="color:#F88;">${hex2(item.location)} (Quest)</span>`;
const bqs=Array.from(locData.seenLocations[item.location]);
return`${hex2(item.location)} (${formatRanges(bqs)})`;
});
locHtmlString=locStrings.join('<br>');
}else{
locHtmlString=C19;
}
const rng35=advanceATRng(mapData.MapSeed,35),rng36=lcg(rng35);
const atValues=[rng35,rng36,lcg(rng36)].map(atFromRng);
const atHtmlString=`[35] ${atValues[0]}<br>[36] ${atValues[1]}<br>[37] ${atValues[2]}`;
const rn=calcR2N2(mapData.MapSeed);
const fmtRN=v=>v===-1?`<span style="color:#555;">—</span>`:`<span style="color:#0f0;">${v}</span>`;
const rnHtml=`<span style="color:#f88;">[R2] ${fmtRN(rn.r2)}</span><br><span style="color:#f88;">[+3] ${fmtRN(rn.r2_3)}</span><br><span style="color:#8cf;">[N2] ${fmtRN(rn.n2)}</span>`;
const wSum=calcWalkCostUpToFloor(mapData,mapData.floorCount);
const wHtml=wSum!==null?`<span style="color:#ffc90e;">${fmtStep(wSum)}</span>`:`<span style="color:#555;">—</span>`;
const boxData=mapData.getMapBoxCounts();
const boxCounts=boxData.counts;
const totalBoxes=boxData.total;
let boxCountHtmlArr=[];
for(let r=10;r>=1;r--){
if(boxCounts[r]>0){
boxCountHtmlArr.push(`<span style="margin-right:5px;display:inline-flex;align-items:center;gap:3px;font-size:12px;"><span class="rank-${CHEST_RANK[r]}" style="color:#000;font-size:9px;font-weight:700;width:17px;height:17px;display:inline-flex;align-items:center;justify-content:center;border-radius:2px;">${CHEST_RANK[r]}</span><span style="color:#fff;font-weight:500;">${boxCounts[r]}</span></span>`);
}
}
let boxString=boxCountHtmlArr.length>0?boxCountHtmlArr.join(''):'<span style="color:#888;">'+C09+'</span>';
const nm=(l,a,b)=>`<span style="display:inline-flex;align-items:flex-start;"><span>${l}:&nbsp;</span><strong style="line-height:1.4;"><span style="display:block;color:#ffd700">${a}</span><span style="display:block;color:#ffd700">${b}</span></strong></span>`;
const col=(l,c,ta,h)=>`<span style="display:inline-block;vertical-align:top;border-left:1px dashed #4a4a8a;padding-left:10px;margin-left:4px;">${l}:
<strong style="display:block;${c}font-family:monospace;font-size:12px;margin-top:2px;${ta}">${h}</strong></span>`;
let html=`<div class="info-bar">
<span>Rank: <strong>${rStr}</strong></span>
<span>Seed: <strong>${seedHex}</strong></span>
${nm(C01,mapData.mapName,mapData.mapNameJP)}
${nm(C02,mapData.mapTypeName,mapData.mapTypeNameJP)}
<span>${C03}: <strong>${mapData.monsterRank}</strong></span>
<span>${C04}: <strong>${mapData.floorCount}</strong></span>
${nm('Boss',mapData.bossName,mapData.bossNameJP)}
${col(C05,'color:#0ff;','',locHtmlString)}
${col(C06,'color:#4c4;','text-align:left;',atHtmlString)}
${col(C07,'','text-align:left;',rnHtml)}
${col('A*','','text-align:left;',wHtml)}
</div>`;
el.innerHTML=html;
byId('map_box_counts').innerHTML=boxString;
byId('map_box_total').textContent=`📦 ${totalBoxes}`;
html='<div class="floor-tabs">';
const ELIST_TAB_COLORS={none:'#c0c0c0',only:'#FFC90E',reduced:'#B5E61D',partial:'#00A2E8'};
for(let i=0;i<mapData.floorCount;i++){
const einfo=getFloorElistInfo(mapData,i);
if(einfo.state)Object.assign(einfo,classifyElistState(einfo.state));
floorElist.push(einfo);
const color=ELIST_TAB_COLORS[einfo.kind];
const tabStyle=color?` style="background:${color};color:#000;border-color:${color}"`:'';
html+=`<div class="floor-tab${i===activeFloor?' active':''}"${tabStyle} onclick="switchFloor(${i})">B${i+1}F</div>`;
}
byId('map_floors').innerHTML=html+'</div><div class="floor-content" id="floor-content"></div>';
switchFloor(activeFloor);
}
function getCanvasTilePoint(canvas,event){
const rect=canvas.getBoundingClientRect();
const point=event.touches&&event.touches[0]||event.changedTouches&&event.changedTouches[0]||event;
return{
x:Math.floor((point.clientX-rect.left)/TILE_SIZE),
y:Math.floor((point.clientY-rect.top)/TILE_SIZE),
};
}
function showMapCoordinate(event){
const view=floorViews.get(activeFloor);
if(!view||event.target!==view.canvas)return;
const{canvas,marks}=view;
const{x,y}=getCanvasTilePoint(canvas,event);
const d=mapData.di[activeFloor];
const inside=x>=0&&x<d[2]&&y>=0&&y<d[3];
const cell=(y<<4)+x;
const mark=inside&&marks[cell];
if(event.type==='click'){
if(mark&&mark.box)showChestTimer(activeFloor,mark.box-1,x,y);
return;
}
const tile=inside&&d[792+cell];
const label=inside?`(${x},${y}) ${(mark&&mark.hover)||tileNames[tile]||'tile:'+tile}`:'';
const coord=canvas.nextElementSibling;
if(coord.textContent!==label)coord.textContent=label;
canvas.style.cursor=mark&&mark.box?'pointer':'default';
}
function switchFloor(f){
const current=byId('floor-content');
const floors=current.parentElement;
const previous=floorViews.get(activeFloor);
if(previous){
previous.canvas.parentElement.scrollLeft=0;
previous.canvas.style.cursor='';
previous.canvas.nextElementSibling.textContent='';
}
if(f!==activeFloor){
const tabs=floors.firstElementChild.children;
tabs[activeFloor].classList.remove('active');
tabs[f].classList.add('active');
activeFloor=f;
}else if(previous)return;
const cached=floorViews.get(f);
let view=cached;
if(cached){
floorViews.delete(f);
}else if(floorViews.size===3){
const[oldest,reusable]=floorViews.entries().next().value;
floorViews.delete(oldest);
view=reusable;
}else{
const panel=current.cloneNode(false);
panel.lang=document.documentElement.lang;
panel.innerHTML='<div class="map-container"><canvas id="mapCanvas" title=""></canvas><div id="coordDisplay" style="position:absolute;bottom:4px;right:8px;font-size:11px;color:#aaa;font-family:monospace;pointer-events:none"></div></div><div class="floor-info"><h3>B</h3><table></table></div>';
view={panel,canvas:panel.querySelector('canvas')};
}
if(!cached)renderFloor(f,view);
if(cached&&previous){
current.removeAttribute('id');
previous.canvas.removeAttribute('id');
previous.canvas.nextElementSibling.removeAttribute('id');
if(!view.panel.isConnected)floors.appendChild(view.panel);
}else current.replaceWith(view.panel);
if(!view.panel.id){
view.panel.id='floor-content';
view.canvas.id='mapCanvas';
view.canvas.nextElementSibling.id='coordDisplay';
}
floorViews.set(f,view);
}
function renderFloor(f,view){
const d=mapData.di[f];
const w=d[2],h=d[3],boxCount=d[8];
const up=mapData.getUpStair(f);
const down=mapData.getDownStair(f);
const lastFloor=f===mapData.floorCount-1;
const marks=view.marks=[];
marks[(down.y<<4)+down.x]={tile:5,label:'▼',hover:lastFloor?'Boss▼':D06+'▼'};
marks[(up.y<<4)+up.x]={tile:4,label:'▲',hover:D05+'▲'};
let infoHtml=`<tr><td>${C10}</td><td>${w} × ${h}</td></tr><tr><td>${C11}</td><td>▲ (${up.x}, ${up.y})　${lastFloor?'Boss':'▼'} (${down.x}, ${down.y})</td></tr>`;
const{hex,state,dValue,kind,count}=floorElist[f];
const stateHtml=state?` <span style="background:#f4c;color:#fff;padding:1px 5px;border-radius:3px;font-size:10px;margin-left:6px;white-space:nowrap;">${state}</span>`:'';
infoHtml+=`<tr><td>ElistOfs</td><td style="font-family:monospace;color:#4c4;">${hex}${stateHtml}${makeDBadge(dValue)}</td></tr>`;
const envType=mapData._details[3];
const floorMR=floorMRAt(mapData._details[2],f);
const only=(ONLY_MONSTERS[envType]||[])[floorMR];
let pills='',normalIndex=0;
for(const entry of getSpawnList(envType,floorMR)){
if(entry.length!==3)continue;
const id=entry[0];
const gray=kind==='only'?id!==only:kind==='none'||(kind==='reduced'&&normalIndex>=count);
normalIndex++;
if(!MONSTER_DB[id])continue;
const style=gray?'color:#555;background:#1a1a2e;':'color:#ddd;background:#2a2a4a;';
pills+=`<span class="mon-pill" style="${style}">${getMonsterDisplayName(id)}</span>`;
}
if(pills)infoHtml+=`<tr><td>${C12}</td><td class="mon-td">${pills}</td></tr>`;
if(boxCount>0){
const lang=DISPLAY_LANG==='EN'?0:1;
infoHtml+=`<tr><td>${C13}</td><td>${boxCount} <font color=#666>${C14}</font></td></tr>`;
for(let i=0;i<boxCount;i++){
const box=mapData.getBoxInfo(f,i);
const rn=CHEST_RANK[box.rank]||box.rank;
marks[(box.y<<4)+box.x]={tile:6,label:(CHEST_RANK[box.rank]||'?')+(i+1),box:i+1};
infoHtml+=`<tr><td>${C15} ${i+1}</td><td>
<div class="chest-row"><span class="chest-rank rank-${rn}">Rank ${rn}</span> (${box.x}, ${box.y})</div>
`;
for(const[sec,mode,label]of chestItemModes){
const item=mapData.getBoxItem(f,i,sec)[lang]||'?';
infoHtml+=`<div class="chest-item"><span class="chest-item-${mode}">Item (${label}): ${item}</span></div>\n`;
}
infoHtml+='</td></tr>';
}
}else{
infoHtml+=`<tr><td>${C15}</td><td>${C16}</td></tr>`;
}
const{panel,canvas}=view;
const info=panel.lastElementChild;
info.firstElementChild.firstChild.data='B'+(f+1)+'F';
info.lastElementChild.innerHTML=infoHtml;
const canvasW=w*TILE_SIZE,canvasH=h*TILE_SIZE;
if(canvas.width!==canvasW)canvas.width=canvasW;
if(canvas.height!==canvasH)canvas.height=canvasH;
const ctx=canvas.getContext('2d');
ctx.fillStyle=WALL_COLOR;
ctx.fillRect(0,0,canvasW,canvasH);
for(let y=0;y<h;y++){
const row=792+(y<<4);
for(let x=0;x<w;){
const start=x++;
const tile=d[row+start];
while(x<w&&d[row+x]===tile)x++;
if(tile===1||tile===3)continue;
ctx.fillStyle=tile===2||tile===8?COLORS[tile]:COLORS[0];
ctx.fillRect(start*TILE_SIZE,y*TILE_SIZE,(x-start)*TILE_SIZE,TILE_SIZE);
}
}
ctx.textAlign='center';
ctx.textBaseline='middle';
marks.forEach((mark,cell)=>{
const x=(cell&15)*TILE_SIZE,y=(cell>>4)*TILE_SIZE;
ctx.fillStyle=COLORS[mark.tile];
ctx.fillRect(x,y,TILE_SIZE,TILE_SIZE);
ctx.fillStyle=WALL_COLOR;
ctx.save();
ctx.translate(x+TILE_SIZE/2,y+TILE_SIZE/2);
if(mark.box){
ctx.font='11px sans-serif';
ctx.scale(1,1.35);
}else ctx.font='bold 12px sans-serif';
ctx.fillText(mark.label,0,0);
ctx.restore();
});
ctx.lineWidth=2;
ctx.strokeStyle='rgba(0,0,0,0.25)';
ctx.stroke(floorGrid);
ctx.fillStyle='rgba(0,0,0,0.3)';
ctx.font='9px monospace';
ctx.textBaseline='top';
for(let x=0;x<w;x++)ctx.fillText(x,(x+0.5)*TILE_SIZE,2);
ctx.textBaseline='middle';
ctx.textAlign='left';
for(let y=0;y<h;y++)ctx.fillText(y,2,(y+0.5)*TILE_SIZE);
}
function showChestTimer(floorIndex,boxIndex,x,y){
const modal=byId('chestModal');
const title=byId('chestModalTitle');
const body=byId('chestModalBody');
const boxInfo=mapData.getBoxInfo(floorIndex,boxIndex);
const rn=CHEST_RANK[boxInfo.rank]||boxInfo.rank;
title.textContent=`B${floorIndex+1}F ${C15} ${boxIndex+1} (Rank ${rn}) @ (${x}, ${y})`;
let results=[];
let currentStart=0;
let[currentItemEN,currentItemJP]=mapData.getBoxItem(floorIndex,boxIndex,0);
for(let s=1;s<=255;s++){
let[itemEN,itemJP]=mapData.getBoxItem(floorIndex,boxIndex,s);
if(itemEN!==currentItemEN){
results.push({start:currentStart,end:s-1,itemEN:currentItemEN,itemJP:currentItemJP});
currentStart=s;
currentItemEN=itemEN;
currentItemJP=itemJP;
}
}
results.push({start:currentStart,end:255,itemEN:currentItemEN,itemJP:currentItemJP});
let htmlEN='';
let htmlJP='';
results.forEach(res=>{
const rangeStr=res.start===res.end?(res.start+CHEST_TIMER_OFFSET).toString().padStart(3,'0'):`${(res.start+CHEST_TIMER_OFFSET).toString().padStart(3,'0')} ~ ${(res.end+CHEST_TIMER_OFFSET).toString().padStart(3,'0')}`;
const isHighlight=(res.start<=2&&res.end>=1);
const rowStyle=isHighlight?'background: rgba(255, 215, 0, 0.15);border-left: 3px solid #ffd700;padding-left: 8px;':'';
const textStyle=isHighlight?'color: #ffd700;font-weight: bold;':'';
const renderRow=item=>`<div class="timer-row" style="${rowStyle}">
<span class="timer-range" style="${textStyle}">${rangeStr}</span>
<span class="timer-item" style="${textStyle}">${item}</span></div>`;
htmlEN+=renderRow(res.itemEN);
htmlJP+=renderRow(res.itemJP);
});
body.style.padding='0';
body.style.overflowY='hidden';
body.style.display='flex';
body.style.flexDirection='column';
body.innerHTML=`<div class="modal-tabs"></div><div style="padding: 12px 16px;overflow-y: auto;flex: 1;"><div id="ctListEN">${htmlEN}</div><div id="ctListJP">${htmlJP}</div></div>`;
modal.style.display='flex';
switchTab('chest',DISPLAY_LANG!=='EN'?'JP':'EN');
}
const MODAL_TAB_LABELS={TW:'繁體中文',EN:'English',JP:'日本語',SP:'SP'};
const MODAL_CONFIGS={
chest:{id:'chestModal',prefix:'ct',langs:['EN','JP']},
disclaimer:{id:'disclaimerModal',prefix:'disc',langs:['TW','EN','JP','SP']},
h1:{id:'h1Modal',prefix:'h1',langs:['TW','EN','JP']},
h2:{id:'h2Modal',prefix:'h2',langs:['TW','EN','JP']},
h3:{id:'h3Modal',prefix:'h3',langs:['TW','EN','JP']},
};
function switchTab(configKey,lang){
const config=MODAL_CONFIGS[configKey];
const bar=byId(config.id).querySelector('.modal-tabs');
if(!bar.firstChild)bar.innerHTML=config.langs.map(key=>`<div id="${config.prefix}Tab${key}" class="modal-lang-tab${key==='SP'?' modal-lang-tab-compact':''}" onclick="switchTab('${configKey}', '${key}')">${MODAL_TAB_LABELS[key]}</div>`).join('');
config.langs.forEach(key=>{
byId(config.prefix+'Tab'+key).classList.toggle('active',key===lang);
const pane=byId(config.prefix+'List'+key);
pane.hidden=key!==lang;
if(pane.hidden||pane.dataset.tables||!pane.parentNode.classList.contains('modal-lang-scroll-help'))return;
const walker=document.createTreeWalker(pane,NodeFilter.SHOW_COMMENT),range=document.createRange();
const previous=_L;
try{
_L=key==='EN'?0:key==='JP'?2:1;
let next=walker.nextNode();
while(next){
const marker=next;
next=walker.nextNode();
if(marker.data[0]!=='@')continue;
const template=byId(marker.data.slice(1));
range.selectNode(marker);
const content=new Function('T','return `'+template.text+'`')(T);
marker.replaceWith(range.createContextualFragment(content));
}
pane.dataset.tables='1';
}finally{_L=previous;}
});
}
function openModal(configKey){
byId(MODAL_CONFIGS[configKey].id).style.display='flex';
switchTab(configKey,['TW','EN','JP'].includes(DISPLAY_LANG)?DISPLAY_LANG:'TW');
}
function closeModal(configKey){byId(MODAL_CONFIGS[configKey].id).style.display='none';}
window.addEventListener('DOMContentLoaded',()=>{
const schedule=window.requestIdleCallback?(fn)=>window.requestIdleCallback(fn,{timeout:200}):(fn)=>setTimeout(fn,16);
let next=0;
const step=deadline=>{
const started=performance.now();
do{
next+=16;
if(advanceBqCountFeasibility(next))return;
}while(performance.now()-started<4&&(!deadline||deadline.timeRemaining()>1));
schedule(step);
};
schedule(step);
});
window.addEventListener('DOMContentLoaded',()=>{
function populateDropdownObj(selectId,dataObj,nameIdx2){
let selectElement=byId(selectId);
if(!selectElement)return;
Object.keys(dataObj).forEach(key=>{
let item=dataObj[key];
let option=document.createElement("option");
option.value=key;
option.text=`${item[0]} ${item[nameIdx2]}`;
selectElement.appendChild(option);
});
}
MAP_RANK.forEach(r=>{const h=hex2(r),d=r===0xDD;byId('rank').add(new Option(h,'0x'+h,d,d));byId('mrt_inRank').add(new Option(h,h,d,d));});
populateDropdownObj('cond_prefix',PREFIX_NAMES,1);
populateDropdownObj('cond_suffix',SUFFIX_NAMES,1);
populateDropdownObj('cond_locale',LOCALE_NAMES,1);
populateDropdownObj('cond_env',ENV_NAMES,1);
populateDropdownObj('cond_boss',BOSS_NAMES,2);
const boxRow=document.querySelector('.chest-count-row');
for(let r=10;r>=1;r--)boxRow.insertAdjacentHTML('beforeend',`<label>${CHEST_RANK[r]} <input type="number" id="cond_box_${CHEST_RANK[r]}" min="0" max="40" class="cbox-in"></label>`);
const anomOpts=o=>Object.entries(o).map(([k,v])=>`<option value="${k}" data-i18n="${v.i18n}"></option>`).join('');
byId('cond_anomaly').insertAdjacentHTML('beforeend',anomOpts(ANOM_RULE)+'<option disabled>─────</option>'+anomOpts(USP_FAST_MODES));
let topIds=["0B5","01B","0B9"];
let seenIds=new Set(topIds);
let envOrder=[1,2,3,4,5];
let sel=byId('cond_only_mon');
if(sel){
const createOpt=(id)=>{
let opt=document.createElement('option');
let data=MONSTER_DB[id];
opt.value=data.en;
opt.textContent=`${data.en} ${data.jp}`;
return opt;
};
const addSep=()=>{
let s=document.createElement('option');
s.disabled=true;
s.textContent="──────────";
sel.appendChild(s);
};
topIds.forEach(id=>sel.appendChild(createOpt(id)));
addSep();
envOrder.forEach((env,idx)=>{
let added=false;
ONLY_MONSTERS[env].forEach(id=>{
if(id&&!seenIds.has(id)){
seenIds.add(id);
sel.appendChild(createOpt(id));
added=true;
}
});
if(added&&idx<envOrder.length-1)addSep();
});
}
initItemI18n();
switchUILang(DISPLAY_LANG);
const srDiv=byId('searchResults');
if(srDiv&&srDiv.children.length<=1)srDiv.innerHTML='<div style="color:#666;font-size:13px;text-align:center;margin-top:20px;">'+J02+'</div>';
const seedInput=byId('seed');
const rankSelect=byId('rank');
for(const type of['mousemove','touchstart','touchmove','click'])byId('map_floors').addEventListener(type,showMapCoordinate,{passive:true});
if(seedInput){
seedInput.addEventListener('keydown',(e)=>{
if(e.key==='Enter')calculate();
});
}
if(rankSelect){
rankSelect.addEventListener('change',()=>{
if(mapData)calculate();
});
}
function initFreeSearchUI(){
const container=byId('fs_container');
if(!container)return;
let floorOpts=`<option value="0">---</option>`;
for(let i=3;i<=16;i++)floorOpts+=`<option value="${i}">B${i}F</option>`;
let boxOpts=`<option value="-1">---</option>
<option value="0">1</option>
<option value="1">2</option>
<option value="2">3${T('rd','(整列)')}</option>
<option value="3">${T('Non-3','非整列')}</option>`;
let rankOpts=`<option value="0">---</option>`;
for(let r=10;r>=1;r--)rankOpts+=`<option value="${r}">${CHEST_RANK[r]}</option>`;
window.updateFSItems=function(groupId,preserveSelection=false){
let rankSelect=byId(`fs_r_${groupId}`);
let itemSelect=byId(`fs_i_${groupId}`);
if(!rankSelect||!itemSelect)return;
let currentVal=preserveSelection?itemSelect.value:"ANY";
let r=parseInt(rankSelect.value,10);
let itemOpts=`<option value="ANY">---</option>`;
let seen=new Set();
let hasSpecial=false;
const inRank=v=>r===0||getChestRanksForItems(expandItemGroup(v)).includes(r);
[["Sainted soma"],["Ethereal stone"],["Millionaire",T('Millionaire','大富豪')],["Attribeauty"],
["Metasla",T('Metal Slime Equips','金屬史萊姆裝備','メタスラ装備')],["S weapon",T('S Weapon','S武器')]].forEach(([v,label])=>{
if(!inRank(v))return;
itemOpts+=`<option value="${v}">${label||getDispItem(v)}</option>`;
seen.add(v);
hasSpecial=true;
});
if(hasSpecial)itemOpts+=`<option disabled>──────</option>`;
let validItems=[];
if(r===0){
TableR.forEach(p=>{if(!seen.has(p[0])){seen.add(p[0]);validItems.push(p[0]);}});
}else{
let startIdx=TableO[r-1];
let endIdx=(TableO[r]!==undefined)?TableO[r]:TableQ.length;
for(let i=startIdx;i<endIdx;i++){
let itemName=TableR[TableQ[i]][0];
if(!seen.has(itemName)){seen.add(itemName);validItems.push(itemName);}
}
}
validItems.forEach(en=>{itemOpts+=`<option value="${en}">${getDispItem(en)}</option>`;});
itemSelect.innerHTML=itemOpts;
itemSelect.value=[...itemSelect.options].some(o=>!o.disabled&&o.value===currentVal)?currentVal:"ANY";
};
let rows='';
for(let i=1;i<=3;i++){
rows+=`<div style="display:flex;gap:2px;align-items:center;">
<span style="color:#0ff;font-size:10px;width:10px;text-align:center;">${i}</span>
<select id="fs_f_${i}" class="fs-ctl" style="width:45px;">${floorOpts}</select>
<select id="fs_b_${i}" class="fs-ctl" style="width:50px;">${boxOpts}</select>
<select id="fs_r_${i}" onchange="updateFSItems(${i})" class="fs-ctl" style="width:40px;">${rankOpts}</select>
<select id="fs_i_${i}" class="fs-ctl" style="flex:1;width:50px;text-overflow:ellipsis;"></select>
<input type="number" id="fs_t_${i}" value="7" min="5" placeholder="sec" class="fs-ctl" style="width:35px;text-align:center;"></div>`;
}
container.innerHTML=rows;
for(let i=1;i<=3;i++){
updateFSItems(i);
}
}
initFreeSearchUI();
initATDetailUI();
const urlParams=new URLSearchParams(window.location.search);
const urlId=urlParams.get('id');
if(urlId&&/^[0-9A-Fa-f]{6}$/.test(urlId)){
const urlRank=urlId.substring(0,2).toUpperCase();
const urlSeed=urlId.substring(2,6).toUpperCase();
const rankEl=byId('rank');
const seedEl=byId('seed');
const rankVal='0x'+urlRank;
if([...rankEl.options].some(o=>o.value===rankVal)){
rankEl.value=rankVal;
seedEl.value=urlSeed;
}
}
calculate();
});
let isModalDragging=false;
const allModalIds=Object.values(MODAL_CONFIGS).map(config=>config.id);
window.addEventListener(window.PointerEvent?'pointerdown':'mousedown',(e)=>{
if(allModalIds.includes(e.target.id)){isModalDragging=false;}
else{isModalDragging=true;}
});
window.addEventListener(window.PointerEvent?'pointerup':'mouseup',(e)=>{
const target=document.elementFromPoint(e.clientX,e.clientY);
if(!isModalDragging&&target&&allModalIds.includes(target.id)){target.style.display='none';}
isModalDragging=false;
});
function addHelpBtn(text,title,css,onclick,id){
const h4=document.querySelector('#unified_search_panel h4');
if(!h4)return false;
const b=document.createElement('button');
if(id)b.id=id;
b.textContent=text;
b.title=title;
b.className='help-btn';
b.style.cssText=css;
b.onclick=onclick;
h4.appendChild(b);
return true;
}
(function initCPUBenchmark(){
if(document.readyState==='loading'){window.addEventListener('DOMContentLoaded',initCPUBenchmark,{once:true});return;}
addHelpBtn('💻','CPU Benchmark','--hb-bd:#088;font-size:11px;',startCPUBenchmark,'cpuBenchBtn');
function startCPUBenchmark(){
if(isSearching){requestSearchCancel();return;}
const t0=performance.now();
isSearching=true;searchCancel=false;
const restore=setStopButton(byId('cpuBenchBtn'),'🛑'),{progressSpan}=initSearchResultArea();
let hits=0;
runSearchJob({
kind:'scan',
processor:'fastest',
params:{searchOnlyWithD:false,fastestMode:'map',showFloors:true,slowest:true},
conds:JSON.parse(JSON.stringify(getUltimateConds()),(k,v)=>typeof v==='string'?'':typeof v==='number'?0:typeof v==='boolean'?false:v),
searchFilterLoc:true,
ranks:MAP_RANK,
startSeed:0,endSeed:0x7FFF,
lang:DISPLAY_LANG,
discard:true,
},{
onProgress:p=>{hits=p.hits;progressSpan.textContent=searchProgressMsg(p,'map');},
onDone:d=>{restoreSearchUI(restore);progressSpan.textContent=searchDoneMsg(d.hits)+' ⏱ '+((performance.now()-t0)/1000).toFixed(2)+'s';},
onError:msg=>handleSearchError('搜尋過程發生錯誤：',msg,restore,progressSpan,hits),
});
}
})();
const MRT_PREVIEW_ROWS=30;
const MRT_HL={};
MRT_HL['Sainted soma']={bg:'#FFC90E',fg:'#000'};
ITEMS_S_WEAPONS.forEach(w=>MRT_HL[w]={bg:'#1a8a3c',fg:'#fff'});
MRT_HL['Ethereal stone']={bg:'#c018a0',fg:'#fff'};
ITEMS_METAL_SLIME.forEach(i=>MRT_HL[i]={bg:'#383850',fg:'#d0d8f0'});
ITEMS_MILLIONAIRE.forEach(i=>MRT_HL[i]={bg:'#08c',fg:'#fff'});
MRT_HL['Lucida shard']={bg:'#B5E61D',fg:'#000'};
['Dangerous bustier','Fuddle bow'].forEach(i=>MRT_HL[i]={bg:'#FFAEC9',fg:'#000'});
const MRT_RK_COLORS={10:'#f4f',9:'#fa0',8:'#4cf',7:'#8f8',6:'#ff8',5:'#aaa',4:'#888',3:'#666',2:'#555',1:'#444'};
const MRT_PRESETS={
'DD,263C':{custom:{3:[0],4:[0],7:[0],8:[1],9:[0],10:[0],11:[0],12:[0],13:[0],14:[0],15:[0],16:[0]}},
'B5,3CA2':{custom:{4:[0],5:[0],6:[0],7:[0],8:[0,2],9:[0],10:[1],13:[0],14:[0]}},
'DD,2E7A':{custom:{3:[0],4:[0],6:[0],7:[1],9:[0],10:[0],11:[0,2],12:[1]}},
'C9,7FE0':{custom:{3:[0],4:[0,2],5:[0],8:[0],9:[1],10:[0],11:[0],12:[0],13:[0]}},
'C9,2AC6':{custom:{3:[0,1]}},
'DD,32BB':{custom:{3:[0,1,2],4:[0,1]}},
'DD,235E':{custom:{3:[0,1]}},
'C9,158D':{custom:{3:[0,1]}},
'DD,5C43':{custom:{3:[0,1],4:[0],5:[1],6:[0],9:[0],10:[0],11:[0],13:[0,1],14:[1]}},
'DD,47D0':{custom:{3:[0,1],4:[1],5:[0],6:[0],7:[0,1,2],8:[0]}},
'DD,1341':{custom:{3:[0,1,2],5:[0],6:[0,1],7:[0]}},
};
let mrtEngine=null,mrtChests=[],mrtVisChests=[],mrtFilter='ALL',mrtCustom=null,mrtHiddenChests=new Set(),mrtRankWidths={};
function mrtMeasureRankWidths(){
const canvas=document.createElement('canvas');
const ctx=canvas.getContext('2d');
const isMobile=window.innerWidth<=600;
const isEN=mrtLang!=='jp';
ctx.font=(isMobile?'10px ':'11px ')+(isEN?'system-ui,-apple-system,sans-serif':'"Hiragino Sans","PingFang TC",sans-serif');
mrtRankWidths={};
const ranks=new Set(mrtChests.map(cd=>cd.rank));
for(const rank of ranks){
let maxW=0,acc=0;
for(let i3=TableO[rank-1];i3<TableO[rank];i3++){
if(acc>99)break;
acc+=TableP[i3];
const r=TableR[TableQ[i3]];
const name=isEN?(r[0]||'\u2014'):(r[1]||r[0]||'\u2014');
const w=ctx.measureText(name).width;
if(w>maxW)maxW=w;
}
mrtRankWidths[rank]=Math.ceil(maxW)+12;
}
}
let mrtLang=DISPLAY_LANG==='EN'?'en':'jp',mrtRunning=false,mrtRAF=null,mrtOrigin=0,mrtRealSec=0,mrtElapsedMs=0;
function mrtInternalSec(){return mrtRealSec-CHEST_TIMER_OFFSET;}
function mrtGetStartSec(){
const el=byId('mrt_timerStart');
const v=el?parseFloat(el.value):NaN;
return isNaN(v)?0:v;
}
function mrtOpen(){
mrtCacheEls();
mrtLang=DISPLAY_LANG==='EN'?'en':'jp';
const bl=byId('mrt_btnLang');if(bl)bl.textContent=mrtLang.toUpperCase();
mrtPopulateCustomHL();
const modal=byId('marathonModal');
modal.classList.add('open');
const rSel=byId('rank');
const sSel=byId('seed');
if(rSel){const v=rSel.value.replace('0x','');byId('mrt_inRank').value=v;}
if(sSel&&sSel.value)byId('mrt_inSeed').value=sSel.value;
mrtInputChange();
mrtResizeMain();
}
function mrtClose(){clearTimeout(mrtInputTimer);mrtInputTimer=null;mrtResetTimer();byId('marathonModal').classList.remove('open');}
function mrtResizeMain(){
const tb=document.querySelector('#marathonModal .mrt-topbar');
const ma=byId('mrt_mainArea');
if(tb&&ma)ma.style.height=(window.innerHeight-tb.offsetHeight)+'px';
}
function mrtCompute(){
const seed=parseInt(uiVal('mrt_inSeed').trim(),16);
if(isNaN(seed)||seed<0||seed>0x7FFF){byId('mrt_mainArea').innerHTML='<p style="color:#f44;padding:20px">Invalid Seed</p>';return;}
mrtEngine=new GrottoDetail();
mrtEngine.MapSeed=seed;
mrtEngine.MapRank=parseInt(uiVal('mrt_inRank'),16);
mrtEngine.calculateDetail();
mrtChests=[];
for(let f=0;f<mrtEngine.floorCount;f++){
const d=mrtEngine.di[f];
for(let b=0;b<d[8];b++){
const info=mrtEngine.getBoxInfo(f,b);
mrtChests.push({floor:f,floorNum:f+1,floorLabel:'B'+(f+1)+'F',box:b,rank:info.rank,rankName:CHEST_RANK[info.rank]||'?'});
}
}
mrtMeasureRankWidths();
mrtBuildTable();
mrtRenderRows();
}
function mrtIsVis(cd){
if(mrtFilter==='CUSTOM'&&mrtCustom){const a=mrtCustom[cd.floorNum];return a?a.includes(cd.box):false;}
if(mrtFilter==='SA')return cd.rank>=9;
if(mrtFilter==='AB')return cd.rank===9||cd.rank===8;
return true;
}
function mrtBuildTable(keepScroll){
const area=byId('mrt_mainArea');
const savedScroll=keepScroll?area.scrollLeft:0;
area.scrollLeft=0;area.scrollTop=0;
mrtVisChests=mrtChests.filter(cd=>mrtIsVis(cd)&&!mrtHiddenChests.has(cd.floor+':'+cd.box));
if(!mrtVisChests.length){area.innerHTML='<p style="color:#555;padding:20px;text-align:center">No chests</p>';return;}
const gridCols='42px '+mrtVisChests.map(cd=>(mrtRankWidths[cd.rank]||100)+'px').join(' ');
let hdr='<div class="mrt-vhdr-time">sec</div>';
for(let ci=0;ci<mrtVisChests.length;ci++){
const cd=mrtVisChests[ci];
const clr=MRT_RK_COLORS[cd.rank]||'#888';
hdr+='<div class="mrt-vhdr" data-ck="'+cd.floor+':'+cd.box+'" style="cursor:pointer"><span class="mrt-vhdr-floor">'+cd.floorLabel+'</span><br><span class="mrt-vhdr-rk" style="color:'+clr+'">'+cd.rankName+(cd.box+1)+'</span></div>';
}
area.innerHTML='<div class="mrt-vgrid" style="grid-template-columns:'+gridCols+'">'+hdr+'<div id="mrt_vbody" style="display:contents"></div></div>';
area.querySelector('.mrt-vgrid').addEventListener('click',function(e){
const cell=e.target.closest('[data-ck]');
if(!cell)return;
mrtHiddenChests.add(cell.dataset.ck);
mrtMarkFilter(null);
mrtBuildTable(true);mrtRenderRows();
});
if(savedScroll)area.scrollLeft=savedScroll;
}
function mrtRenderRows(){
const vb=byId('mrt_vbody');
if(!vb||!mrtVisChests.length)return;
const is=mrtInternalSec();
const st=Math.max(0,is),ed=st+MRT_PREVIEW_ROWS;
const isEN=mrtLang!=='jp';
const cellCls=isEN?'mrt-vcell mrt-vcell-en':'mrt-vcell';
const parts=[];
for(let s=st;s<=ed;s++){
const cur=(s===is),rCls=cur?' mrt-vrow-cur':'';
parts.push('<div class="mrt-vtime',rCls,'">',String(s+CHEST_TIMER_OFFSET).padStart(3,'0'),'</div>');
for(let ci=0;ci<mrtVisChests.length;ci++){
const cd=mrtVisChests[ci];
const[en,jp]=mrtEngine.getBoxItem(cd.floor,cd.box,s);
const hl=en?MRT_HL[en]:null;
const style=hl?' style="background:'+hl.bg+';color:'+hl.fg+';cursor:pointer"':' style="cursor:pointer"';
const label=mrtLang==='jp'?(jp||en||'\u2014'):(en||'\u2014');
parts.push('<div class="',cellCls,rCls,'" data-ck="',cd.floor,':',cd.box,'"',style,'>',label,'</div>');
}
}
vb.innerHTML=parts.join('');
}
function mrtTimerLoop(){
if(!mrtRunning)return;
mrtElapsedMs=Date.now()-mrtOrigin;
const ns=Math.floor(mrtElapsedMs/1000);
mrtUpdateStopwatch(mrtElapsedMs);
if(ns!==mrtRealSec){mrtRealSec=ns;mrtRenderRows();}
mrtRAF=requestAnimationFrame(mrtTimerLoop);
}
let _mrtTimerText=null,_mrtTimerDisp=null,_mrtBtnStart=null;
function mrtCacheEls(){
_mrtTimerText=byId('mrt_timerText');
_mrtTimerDisp=byId('mrt_timerDisp');
_mrtBtnStart=byId('mrt_btnStart');
}
function mrtUpdateStopwatch(ms){
if(!_mrtTimerText)mrtCacheEls();
if(!_mrtTimerText)return;
const isPrep=ms<0;
const absMs=Math.abs(ms);
const s=Math.floor(absMs/1000);
const cs=Math.floor((absMs%1000)/10);
_mrtTimerText.textContent=isPrep?'-'+String(s).padStart(2,'0')+'.'+String(cs).padStart(2,'0'):String(s).padStart(3,'0')+'.'+String(cs).padStart(2,'0');
_mrtTimerDisp.style.color=isPrep?'#f88':'#0f0';
}
function mrtToggleTimer(){
if(mrtRunning){
mrtRunning=false;
if(mrtRAF){cancelAnimationFrame(mrtRAF);mrtRAF=null;}
_mrtBtnStart.textContent='\u25B6';
_mrtBtnStart.classList.remove('running');
}else{
mrtOrigin=Date.now()-mrtElapsedMs;
mrtRunning=true;
_mrtBtnStart.textContent='\u23F8';
_mrtBtnStart.classList.add('running');
mrtTimerLoop();
}
}
function mrtResetTimer(render=true){
if(mrtRunning){cancelAnimationFrame(mrtRAF);mrtRAF=null;mrtRunning=false;}
const s=mrtGetStartSec();
mrtRealSec=s;mrtElapsedMs=s*1000;
if(_mrtBtnStart){_mrtBtnStart.textContent='\u25B6';_mrtBtnStart.classList.remove('running');}
mrtUpdateStopwatch(mrtElapsedMs);
if(render)mrtRenderRows();
}
const mrtMarkFilter=f=>document.querySelectorAll('#marathonModal .mrt-fbtn').forEach(b=>b.classList.toggle('active',b.dataset.f===f));
function mrtSetFilter(f){
mrtFilter=f;mrtCustom=null;mrtHiddenChests.clear();
mrtMarkFilter(f);
mrtBuildTable();mrtRenderRows();
}
function mrtToggleLang(){
mrtLang=mrtLang==='en'?'jp':'en';
byId('mrt_btnLang').textContent=mrtLang.toUpperCase();
mrtPopulateCustomHL();
mrtMeasureRankWidths();
mrtBuildTable();mrtRenderRows();
}
function mrtApplyPreset(){
const sel=byId('mrt_presets');
if(!sel.value)return;
clearTimeout(mrtInputTimer);mrtInputTimer=null;
const[rank,seed]=sel.value.split(',');
byId('mrt_inRank').value=rank;
byId('mrt_inSeed').value=seed;
const pd=MRT_PRESETS[sel.value];
if(pd&&pd.custom){mrtFilter='CUSTOM';mrtCustom=pd.custom;mrtMarkFilter(null);}
mrtHiddenChests.clear();
mrtResetTimer(false);mrtCompute();
}
function mrtInputChange(){
clearTimeout(mrtInputTimer);mrtInputTimer=null;
byId('mrt_presets').value='';
const seedVal=uiVal('mrt_inSeed').trim();
if(seedVal.length<1||/[^0-9A-Fa-f]/.test(seedVal))return;
mrtCustom=null;mrtFilter='ALL';mrtHiddenChests.clear();
mrtMarkFilter('ALL');
mrtResetTimer(false);mrtCompute();
}
let mrtInputTimer=null;
const debouncedMrtInput=()=>{clearTimeout(mrtInputTimer);mrtInputTimer=setTimeout(mrtInputChange,200);};
const MRT_CUSTOM_HL1={bg:'#801',fg:'#fff'};
const MRT_CUSTOM_HL2={bg:'#3f48cc',fg:'#fff'};
let mrtCustomHL1Item='',mrtCustomHL2Item='';
const MRT_BUILTIN_HL={};
for(const k in MRT_HL)MRT_BUILTIN_HL[k]=MRT_HL[k];
function mrtPopulateCustomHL(){
const seen={},items=[];
TableR.forEach(r=>{if(!seen[r[0]]){seen[r[0]]=true;items.push({en:r[0],jp:r[1]});}});
const isJP=mrtLang==='jp';
items.sort((a,b)=>isJP?a.jp.localeCompare(b.jp,'ja'):a.en.localeCompare(b.en));
['mrt_customHL1','mrt_customHL2'].forEach(id=>{
const sel=byId(id);
if(!sel)return;
const prev=sel.value;
const label=id.endsWith('1')?'\u2014 HL1 \u2014':'\u2014 HL2 \u2014';
let html='<option value="">'+label+'</option>';
items.forEach(it=>{html+='<option value="'+it.en+'">'+(isJP?it.jp:it.en)+'</option>';});
sel.innerHTML=html;
sel.value=prev;
});
}
function mrtApplyCustomHL(){
[mrtCustomHL1Item,mrtCustomHL2Item].forEach(name=>{
if(!name)return;
if(MRT_BUILTIN_HL[name])MRT_HL[name]=MRT_BUILTIN_HL[name];
else delete MRT_HL[name];
});
mrtCustomHL1Item=uiVal('mrt_customHL1');
mrtCustomHL2Item=uiVal('mrt_customHL2');
if(mrtCustomHL1Item)MRT_HL[mrtCustomHL1Item]=MRT_CUSTOM_HL1;
if(mrtCustomHL2Item)MRT_HL[mrtCustomHL2Item]=MRT_CUSTOM_HL2;
mrtRenderRows();
}
window.addEventListener('resize',()=>{const modal=byId('marathonModal');if(modal&&modal.classList.contains('open'))mrtResizeMain();});
const DW_L={
TW:{
name:md=>md.jp,mainFmt:md=>`${md.jp} (${md.en})`,
drop:l=>'掉'+l,book:(b,l)=>'書'+b+l,
tag:['主怪','跟班1','跟班2'],single:'單隻',
corr:n=>`→ 對照上表「${n===1?'1組':n+'組'}」表頭列`,
jr:(a,b)=>`判定 ${a}–${b}`,eq5:'＝上表 5 欄',no:'上表未列',
anchor:'Pattern 錨點（＝判定 1 的 AT 步數）：',
more:m=>`（共 ${m} 個，僅列前 12）`,
nf:'AT 38～2037 步內找不到符合的 Pattern 錨點',
bad:'Seed 需為 1～4 位十六進位',
hits:'命中：',leg:'R＝稀有命中　xN＝通常命中　xx＝落空',sep:'、',
nomon:'此 地形×FloorMR 組合無可選主怪。'
},
EN:{
name:md=>md.en,mainFmt:md=>md.en,
drop:l=>l?'D-'+l:'D',book:(b,l)=>'B'+b+l,
tag:['Main','Sup1','Sup2'],single:'Single',
corr:n=>`→ matches the "(${n===1?'1G':n+'G'})" header row above`,
jr:(a,b)=>`Judg. ${a}–${b}`,eq5:'= 5 cols above',no:'not in table',
anchor:'Pattern anchors (AT step of judgment 1): ',
more:m=>` (${m} total, first 12 shown)`,
nf:'No matching pattern anchor within AT steps 38–2037',
bad:'Seed must be 1–4 hex digits',
hits:'Hits: ',leg:'R = rare hit / xN = normal hit / xx = miss',sep:', ',
nomon:'No selectable main monster for this terrain × FloorMR.'
},
JP:{
name:md=>md.jp,mainFmt:md=>md.jp,
drop:l=>'落'+l,book:(b,l)=>'盗'+b+l,
tag:['メイン','お供1','お供2'],single:'単体',
corr:n=>`→ 上表「${n===1?'1ｸﾞﾙｰﾌﾟ':n+'ｸﾞﾙｰﾌﾟ'}」の見出し行に対応`,
jr:(a,b)=>`判定 ${a}–${b}`,eq5:'＝上表の5欄',no:'上表対象外',
anchor:'パターンの開始位置（＝判定1のATステップ）：',
more:m=>`（全 ${m} 件、先頭12件のみ表示）`,
nf:'AT 38～2037 の範囲に、合うパターンが見つかりません',
bad:'Seed は16進数 1～4 桁で入力',
hits:'命中：',leg:'R＝レア成立　xN＝通常成立　xx＝不成立',sep:'、',
nomon:'この地形×FloorMRでは選択可能なモンスターがいません。'
}
};
const DW_CLSC={cr:'#f88',ct:'#39C5BB',cy:'#ffd700',cp:'#c8c',ck:'#cc8'};
const _dwSel={TW:0,EN:0,JP:0};
const _dwTmr={};
function dwInit(){
['TW','EN','JP'].forEach((L,li)=>{
const patSel=byId('dw_pat_'+L);
const langIndex=[1,0,2][li];
const envSel=byId('dw_env_'+L);
if(envSel)envSel.querySelectorAll('option').forEach((o,i)=>{if(ENV_OPTS[i])o.textContent=ENV_OPTS[i][langIndex];});
if(patSel){
patSel.innerHTML='<option value="none">----</option>';
appendPatternOptions(patSel,langIndex);
}
dwUpd(L);
});
}
function dwUpd(L){
const $=id=>byId(id+'_'+L);
const envEl=$('dw_env');
if(!envEl)return;
_dwSel[L]=0;
const envType=parseInt(envEl.value,10);
const floorMR=parseInt($('dw_mr').value,10);
const X=DW_L[L];
const monSel=$('dw_mon');
monSel.innerHTML='';
const spawnList=getSpawnList(envType,floorMR);
if(spawnList.length)appendSpawnMonsterOptions(monSel,spawnList,X.mainFmt);
dwRender(L);
}
function dwChanged(L){_dwSel[L]=0;dwRender(L);}
function dwRenderDeb(L){_dwSel[L]=0;clearTimeout(_dwTmr[L]);_dwTmr[L]=setTimeout(()=>dwRender(L),200);}
function dwSelStep(L,i){_dwSel[L]=i;dwRender(L);}
function dwRender(L){
const $=id=>byId(id+'_'+L);
const out=$('dw_out');
if(!out)return;
const X=DW_L[L];
const monHex=$('dw_mon').value;
const nameOf=hx=>{const md=MONSTER_DB[hx];return md?X.name(md):'?';};
const envType=parseInt($('dw_env').value,10),floorMR=parseInt($('dw_mr').value,10);
const sup=fillSupportSelects([$('dw_sup1'),$('dw_sup2')],getEncounterModel(envType,floorMR,monHex),envType,floorMR,nameOf,true);
if(!monHex){out.innerHTML=`<span style="color:#888;font-size:11px">${X.nomon}</span>`;return;}
const groups=[{name:nameOf(monHex),color:'#fff',tag:X.tag[0]}];
const s1=sup&&$('dw_sup1').value;
const s2=sup&&$('dw_sup2').value;
if(s1)groups.push({name:nameOf(s1),color:'#a8f',tag:X.tag[1]});
if(s2)groups.push({name:nameOf(s2),color:'#8cf',tag:X.tag[2]});
const n=groups.length;
const LET=['A','B','C'];
const BOOK_CLS=['','ct','cgd','cp','ck'];
const slots=[];
forEachDropSlot(n,[1,1,1,1],(g,bk)=>{slots.push({lbl:bk?X.book(bk,n>1?LET[g]:''):X.drop(n>1?LET[g]:''),cls:bk?BOOK_CLS[bk]:'cr',g});});
const seedStr=($('dw_seed')?$('dw_seed').value:'').trim();
const patKey=$('dw_pat')?$('dw_pat').value:'none';
let scanHtml='',st=null;
if(seedStr&&patKey&&patKey!=='none'){
if(!/^[0-9A-Fa-f]{1,4}$/.test(seedStr)){
scanHtml=`<div style="color:#f66;font-size:11px;margin-bottom:4px">${X.bad}</div>`;
}else{
const seed=parseInt(seedStr,16)>>>0;
const{rare,norm}=dropRarities([monHex,s1,s2].filter(Boolean));
const lv=Math.min(99,Math.max(1,parseInt($('dw_lv').value,10)||99));
const tLvs=[lv,lv,lv,lv];
const evidence=scanDropPatternStarts(seed,patKey,buildDropSlots(n,rare,norm,tLvs),38,2037,60);
const matches=evidence.map(item=>item.start);
if(!matches.length){
scanHtml=`<div style="color:#f80;font-size:11px;margin-bottom:4px">${X.nf}</div>`;
}else{
const sel=Math.min(_dwSel[L],matches.length-1);
_dwSel[L]=sel;
const seq=evidence[sel].simulation.seq;
st=[];
let si=-1;
for(const e of seq){
if(e.type.indexOf('(R)')>=0){si++;st[si]=e.red?'R':'x';}
else if(e.red&&st[si]==='x')st[si]='N';
}
const chips=matches.slice(0,12).map((s,i)=>
`<span onclick="dwSelStep('${L}',${i})" style="cursor:pointer;padding:0 5px;border:1px solid ${i===sel?'#0f0':'#555'};border-radius:3px;color:${i===sel?'#0f0':'#aaa'};margin:0 3px 2px 0;display:inline-block">${s}</span>`).join('');
const moreTxt=matches.length>12?`<span style="color:#666;font-size:10px">${X.more(matches.length)}</span>`:'';
scanHtml=`<div style="font-size:11px;margin-bottom:4px;color:#0ca">${X.anchor}${chips}${moreTxt}</div>`;
}
}
}
let html=scanHtml+'<div style="margin-bottom:6px;font-size:12px">'+
groups.map((gr,i)=>`<span style="color:#0ff">${n>1?LET[i]:X.single}</span>＝<span style="color:${gr.color}">${gr.name}</span><span style="color:#666;font-size:10px">(${gr.tag})</span>`).join('　')+
`　<span style="color:#888;font-size:11px">${X.corr(n)}</span></div>`;
html+='<table class="h1c" style="margin-bottom:4px">';
for(let r=0;r*5<slots.length;r++){
html+='<tr><td class="bg" style="width:18%">'+X.jr(r*5+1,r*5+5)+(
r===0?`<br><span style="color:#0ca;font-size:10px">${X.eq5}</span>`:`<br><span style="color:#666;font-size:10px">${X.no}</span>`)+'</td>';
for(let c=0;c<5;c++){
const s=slots[r*5+c];
let stat='',bg='';
if(st){
const v=st[r*5+c];
if(v==='R'){stat='<br><b class="cr">R</b>';bg=';background:#2a0a0a';}
else if(v==='N'){stat='<br><b class="cc">xN</b>';bg=';background:#0a2020';}
else stat='<br><span class="cx">xx</span>';
}
html+=`<td style="padding:4px${bg}"><b class="${s.cls}">${s.lbl}</b><br><span style="color:${groups[s.g].color};font-size:11px">${groups[s.g].name}</span>${stat}</td>`;
}
html+='</tr>';
}
html+='</table>';
if(st){
const hitR=[],hitN=[];
st.forEach((v,i)=>{if(v==='R')hitR.push(i);else if(v==='N')hitN.push(i);});
const fmt=i=>`<span style="color:${DW_CLSC[slots[i].cls]};font-weight:bold">${slots[i].lbl}</span>·<span style="color:${groups[slots[i].g].color}">${groups[slots[i].g].name}</span>`;
html+=`<div style="font-size:11px;margin-bottom:2px"><span style="color:#0ca">${X.hits}</span><span style="color:#f88;font-weight:bold">R </span>${hitR.length?hitR.map(fmt).join(X.sep):'—'}　<span style="color:#ccc;font-weight:bold">N </span>${hitN.length?hitN.map(fmt).join(X.sep):'—'}<span style="color:#555;font-size:10px">　${X.leg}</span></div>`;
}
out.innerHTML=html;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',dwInit);
else setTimeout(dwInit,0);
function exportSearchResults(convert){
try{
const items=document.querySelectorAll('#searchGrid .search-result-item');
if(items.length===0){
alert(A06);
return;
}
let txtContent="RANK,SEED,"+T('Result','搜尋結果','検索結果')+"\n";
const envNames=new Set(Object.values(ENV_NAMES).flat().map(n=>n.toLowerCase()));
const keepLine=line=>{
if(/Lv\.?\s*\d+/i.test(line))return false;
if(envNames.has(line.toLowerCase()))return false;
return true;
};
const tagLines=row=>{
const c=row.cloneNode(true);
c.removeChild(c.firstChild);
c.querySelectorAll('br').forEach(br=>br.replaceWith('\0'));
return c.textContent.split('\0').map(t=>t.replace(/[ \t\n\r\f]+/g,' ').trim()).filter(t=>t!=="");
};
let seedRows=[];
const flushSeedRows=()=>{
seedRows.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
for(const r of seedRows)txtContent+=r[2];
seedRows=[];
};
items.forEach(item=>{
if(item.classList.contains('srs')){
const seed=+item.dataset.seed,lines=[...item.querySelectorAll('.srs-lines > span')];
for(const b of item.querySelectorAll('.srs-ranks button')){
const rank=b.textContent,fc=+b.dataset.fc,row=b.parentNode.classList.contains('srs-rr')?b.parentNode:null;
const text=[...(row?tagLines(row):[]),...lines.filter(s=>+s.dataset.f<fc).map(s=>s.textContent.trim())].filter(keepLine).join(" / ");
seedRows.push([MAP_RANK.indexOf(parseInt(rank,16)),seed,`${rank},${hex4(seed)},${text}${b.dataset.hasD==="true"?",D":""}\n`]);
}
return;
}
flushSeedRows();
let lines=item.innerText.split('\n').map(s=>s.trim()).filter(s=>s!=="");
if(lines.length===0)return;
let firstLine=lines[0];
let seed="";
let rank="--";
let seedMatch=firstLine.match(/^([0-9A-F]{4})/i);
if(seedMatch)seed=seedMatch[1].toUpperCase();
let rankMatch=firstLine.match(/\(Rank\s*([0-9A-F]{2})\)/i);
if(rankMatch)rank=rankMatch[1].toUpperCase();
let resultLines=lines.slice(1).filter(keepLine);
let resultText=resultLines.join(" / ");
if(/^(B3F|B4F|B9F|B10F)\s+(Solo|Party|一人旅|即開)/i.test(resultText)||/^B\d+F\s+[⑤⑨]\s*x/.test(resultText)){
const itemName=item.closest('#searchGrid').dataset.searchItem;
if(itemName)resultText=`${getDispItem(itemName)} ${resultText}`;
}
txtContent+=`${rank},${seed},${resultText}${item.dataset.hasD==="true"?",D":""}\n`;
});
flushSeedRows();
const[content,type,ext]=convert?convert(txtContent):[txtContent,'text/plain','txt'];
const blob=new Blob([content],{type:type+';charset=utf-8'});
const url=URL.createObjectURL(blob);
const a=document.createElement('a');
a.href=url;
const legacyIOS=/iP(?:hone|ad|od).*OS 12[_\.]/.test(navigator.userAgent);
if(legacyIOS||!('download'in a)){a.target='_blank';a.rel='noopener';}
else a.download=`DQ9_Search_Results_${new Date().getTime()}.${ext}`;
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
setTimeout(()=>URL.revokeObjectURL(url),60000);
}catch(error){
alert(A07+error.message);
console.error("匯出錯誤詳細資訊：",error);
}
}
function searchResultsCSV(txt){
const rows=[['Rank','Seed',G06,T('BQ','BQ','Base値'),T('Map Name','地圖名','地図名'),'Lv','Boss','SMR',G10,C02,...'SABCDEFGHI',T('ElistOfs Status','ElistOfs狀態','ElistOfs状態')].join(',')];
const cell=v=>(v=''+v,/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v);
for(const line of txt.split('\n').slice(1)){
const[rStr,seedHex]=line.split(','),info=[];
if(!seedHex)continue;
let locs=[['','']];
if(RANKS[rStr]){
const e=new GrottoDetail();
e.MapSeed=parseInt(seedHex,16);
e.MapRank=parseInt(rStr,16);
e.calculateDetail();
const box=e.getMapBoxCounts().counts,elist=[],{outputOrder,seenLocations}=calcLocations(e.MapSeed,rStr);
for(let f=0;f<e.floorCount;f++){
const{state}=getFloorElistInfo(e,f);
if(state)elist.push(`B${f+1}F: ${state}`);
}
if(outputOrder.length)locs=outputOrder.map(o=>[hex2(o.location),o.timer===QUEST015?'Quest':formatRanges([...seenLocations[o.location]])]);
info.push(dispName(e).replace(/ ?Lv\.?\d+$/,''),e._details[4],dispBoss(e),e.monsterRank,e.floorCount,ENV_OPTS[e._details[3]-1]);
for(let r=10;r>=1;r--)info.push(box[r]);
info.push(elist.join(' / '));
}else while(info.length<17)info.push('');
for(const loc of locs)rows.push([rStr,seedHex,...loc].map(v=>v&&`="${v}"`).concat(info).map(cell).join(','));
}
return['\uFEFF'+rows.join('\n')+'\n','text/csv','csv'];
}
window.addEventListener('DOMContentLoaded',()=>{
const txt=byId('btnExport'),csv=txt.cloneNode(),pair=document.createElement('span');
csv.removeAttribute('id');
csv.removeAttribute('data-i18n');
csv.setAttribute('onclick','exportSearchResults(searchResultsCSV)');
csv.textContent='CSV';
pair.className='cb-pair';
txt.before(pair);
pair.append(txt,csv);
});
window.addEventListener('DOMContentLoaded',()=>{
const{userAgent,platform,maxTouchPoints}=navigator;
const appleTouch=/iPhone|iPad|iPod/.test(userAgent)||(platform==='MacIntel'&&maxTouchPoints>1);
if(!appleTouch&&!/Android/.test(userAgent))return;
const fields='input[type="number"],input[data-hex],input[id^="dw_seed_"]';
const keypadFields=new Set();
for(const field of document.querySelectorAll(fields)){
if(field.readOnly)continue;
field.setAttribute('inputmode','none');
if(appleTouch)field.readOnly=true;
keypadFields.add(field);
}
const keypadFreePercent=37.5;
const style=document.createElement('style');
style.textContent=`
html{overflow-x:hidden;-webkit-text-size-adjust:100%;text-size-adjust:100%}
${fields}{touch-action:manipulation}
#mobileKeypad{position:fixed;z-index:10002;transform:translate(-50%,-100%);max-width:324px;height:308px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(6,minmax(0,1fr));grid-gap:4px;padding:7px;background:#111128;border:1px solid #4a4a8a;border-radius:8px;box-shadow:0 4px 16px #0009;touch-action:manipulation}
#mobileKeypad[hidden],#mobileKeypad[data-mode="number"] [data-hex]{display:none}
#mobileKeypad[data-mode="number"]{height:204px;grid-template-rows:repeat(4,minmax(0,1fr))}
html[data-keypad="page"] body{padding-bottom:var(--keypad-inset)}
html[data-keypad="modal"] .modal-overlay[data-keypad]{flex-direction:column;padding:var(--keypad-inset)}
html[data-keypad="modal"] .modal-overlay[data-keypad]>div{min-height:0}
#mobileKeypad button{min-height:0;border:1px solid #4a4a8a;border-radius:4px;background:#224;color:#eee;font:700 18px monospace;cursor:pointer}
#mobileKeypad [data-hex]{color:#fa0}
#mobileKeypad button[value="Enter"]{color:#0ff;border-color:#088}
#mobileKeypad button:active{background:#345}
`;
document.head.appendChild(style);
const keypad=document.createElement('div');
keypad.id='mobileKeypad';
keypad.hidden=true;
keypad.setAttribute('role','group');
keypad.innerHTML=Array.from('DEFABC7894561230',key=>`<button type="button" value="${key}"${/[A-F]/.test(key)?' data-hex':''}>${key}</button>`).join('')
+'<button type="button" value="Enter">↵</button><button type="button" value="Backspace">⌫</button>';
document.body.appendChild(keypad);
const numberName=T('Numeric keypad','數字鍵盤','数字キーパッド');
const hexName=T('Hexadecimal keypad','十六進位鍵盤','16進数キーパッド');
const backspaceName=T('Backspace','退格','後退');
const enterName=T('Enter','確認','確定');
const viewport=window.visualViewport;
const root=document.documentElement;
let input=null,modal=null,initialValue='',keypadEdited=false,replaceNumber=false;
let modalScroller=null,modalScrollTop=0,landscape,resizeFrame=0,revealField=false;
const placeKeypad=(panning=false)=>{
if(!input)return;
const width=viewport?viewport.width:innerWidth;
const height=viewport?viewport.height:innerHeight;
const left=viewport?viewport.offsetLeft:0;
const top=viewport?viewport.offsetTop:0;
keypad.style.left=(left+width/2)+'px';
keypad.style.top=(top+height-8)+'px';
keypad.style.width=(width-16)+'px';
keypad.style.maxHeight=(height*(1-keypadFreePercent/100))+'px';
if(root.dataset.keypad&&(modal||!panning)){
const bottom=keypad.getBoundingClientRect().top-8;
if(modal){
const rect=modal.getBoundingClientRect();
const insets=[top-rect.top,rect.right-left-width,rect.bottom-bottom,left-rect.left];
root.style.setProperty('--keypad-inset',insets.map(n=>Math.max(0,n)+'px').join(' '));
}else{
root.style.setProperty('--keypad-inset',Math.max(0,innerHeight-bottom)+'px');
const overlap=input.getBoundingClientRect().bottom-bottom;
if(overlap>0)window.scrollBy(0,Math.ceil(overlap));
}
}
if(modal&&!panning){
const nextLandscape=width>height;
if(modalScroller&&landscape!==undefined&&landscape!==nextLandscape)modalScroller.scrollTop=modalScrollTop;
landscape=nextLandscape;
input.scrollIntoView({block:'nearest',inline:'nearest'});
}
};
const scheduleKeypad=event=>{
if(!input)return;
if(event.type!=='scroll')revealField=true;
if(!resizeFrame)resizeFrame=requestAnimationFrame(()=>{
resizeFrame=0;
const panning=!revealField;
revealField=false;
placeKeypad(panning);
});
};
window.addEventListener('resize',scheduleKeypad);
window.addEventListener('orientationchange',scheduleKeypad);
if(viewport){
viewport.addEventListener('resize',scheduleKeypad);
viewport.addEventListener('scroll',scheduleKeypad);
}
document.addEventListener('mousedown',event=>{
const field=event.target;
if(event.button!==0||!keypadFields.has(field)||document.activeElement===field)return;
field.focus({preventScroll:true});
if(document.activeElement===field)event.preventDefault();
});
document.addEventListener('focusin',event=>{
const field=event.target;
if(field===input||!keypadFields.has(field))return;
const nextModal=field.closest('.modal-overlay');
if(modal&&modal!==nextModal)delete modal.dataset.keypad;
modal=nextModal;
modalScroller=modal&&(field.closest('.modal-lang-scroll,.modal-body')||modal.firstElementChild);
modalScrollTop=modalScroller?modalScroller.scrollTop:0;
landscape=undefined;
if(modal)modal.dataset.keypad='';
root.dataset.keypad=modal?'modal':'page';
input=field;
initialValue=field.value;
keypadEdited=false;
replaceNumber=field.type==='number';
if(replaceNumber)keypad.dataset.mode='number';
else keypad.dataset.mode='hex';
keypad.setAttribute('aria-label',replaceNumber?numberName:hexName);
keypad.querySelector('[value="Backspace"]').setAttribute('aria-label',backspaceName);
keypad.querySelector('[value="Enter"]').setAttribute('aria-label',enterName);
if(!replaceNumber)field.select();
keypad.hidden=false;
placeKeypad();
});
document.addEventListener('input',event=>{
if(event.target===input)replaceNumber=false;
});
document.addEventListener('change',event=>{
if(event.target===input)keypadEdited=false;
},true);
document.addEventListener('focusout',event=>{
if(!input||event.relatedTarget===input||keypad.contains(event.relatedTarget))return;
const field=input;
input=null;
keypad.hidden=true;
requestAnimationFrame(()=>{
if(input)return;
if(modal)delete modal.dataset.keypad;
modal=modalScroller=null;
delete root.dataset.keypad;
root.style.removeProperty('--keypad-inset');
});
if(keypadEdited&&field.value!==initialValue)field.dispatchEvent(new Event('change',{bubbles:true}));
});
document.addEventListener('keydown',event=>{
if(input&&event.target===input&&(event.key==='Enter'||event.key==='Escape'))document.activeElement.blur();
});
keypad.addEventListener('mousedown',event=>event.preventDefault());
const pressKey=event=>{
if(!input||!(event.target instanceof HTMLButtonElement))return;
if(event.type==='touchstart'){
if(!event.cancelable||event.touches.length!==1)return;
event.preventDefault();
}
const key=event.target.value;
if(key==='Enter'){
input.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
return;
}
const previous=input.value;
const backspace=key==='Backspace';
if(input.type==='number'){
if(!backspace&&!/^\d$/.test(key))return;
const value=replaceNumber?'':previous;
replaceNumber=false;
input.value=backspace?value.slice(0,-1):value+key;
}else{
const end=input.selectionEnd;
let start=input.selectionStart;
if(backspace&&start===end)start=Math.max(0,start-1);
else if(!backspace&&previous.length-(end-start)>=input.maxLength)return;
input.setRangeText(backspace?'':key,start,end,'end');
}
if(input.value!==previous){
keypadEdited=true;
input.dispatchEvent(new Event('input',{bubbles:true}));
}
};
keypad.addEventListener('touchstart',pressKey,{passive:false});
keypad.addEventListener('click',pressKey);
});
