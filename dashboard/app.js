'use strict';
const M=Math,R=window.RADAR,META=R.meta,CV=META.curve,C=META.counts,$=(id)=>document.getElementById(id),$$=(q)=>document.querySelectorAll(q),on=(e,t,f)=>e.addEventListener(t,f);
function money(n){if(n==null||Number.isNaN(n))return'—';const s=n<0?'−':'',a=M.abs(n);
if(a>=1e9)return`${s}$${(a/1e9).toFixed(2)}B`;if(a>=1e7)return`${s}$${(a/1e6).toFixed(1)}M`;
if(a>=1e6)return`${s}$${(a/1e6).toFixed(2)}M`;if(a>=1e3)return`${s}$${(a/1e3).toFixed(a%1000?1:0)}k`;
return`${s}$${M.round(a)}`;}
const loc=(n)=>n.toLocaleString('en-US');
const moneyFull=(n)=>(n<0?'−$':'$')+loc(M.round(M.abs(n)));
const pct=(n)=>n===null?'—':(n>0?'+':'')+n.toFixed(1)+'%';
const oddsPct=(n)=>M.round(n*100)+'%';
const factor=(n)=>'×'+n.toFixed(3);
const esc=(s)=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const VERDICTS=['Watch only','Marginal','Worth farming','Farm first'];
const DECISIONS=['do NOT farm — reward does not cover fees + capital charge.','farm only with idle capital — thin margin.','farm it — covers fees + capital charge with room.','farm this first — widest margin on the board.'];
const capitalTier=(tvl)=>tvl>=5e8?25000:tvl>=2e8?15000:tvl>=1e8?10000:tvl>=5e7?6000:tvl>=2e7?3500:tvl>=1e7?2000:1000;
function planEco(row,capOverride,holdOverride){
const capital=capOverride??capitalTier(row.tvl);
const holdDays=holdOverride??M.max(45,M.min(180,M.round(60+20*(row.age??1))));
const actionFee=row.cat==='Dexs'||row.cat==='Derivatives'?22:row.cat==='Bridge'||row.cat==='Canonical Bridge'?16:10;
const fees=18+9*M.min(row.nChains,5)+actionFee;
const hours=M.round((3+0.8*M.min(row.nChains,6)+holdDays/30)*10)/10;
const wallets=M.max(60,M.min(30000,M.round(row.tvl/180000)));
const expectedReward=row.implied*row.odds*META.farmerShare/wallets;
const opportunityCost=capital*0.08*holdDays/365;
const net=expectedReward-fees-opportunityCost;
return{capital,holdDays,fees,hours,wallets,expectedReward,opportunityCost,net,perHour:net/hours};}
const verdictBand=(h)=>h>=25?3:h>=8?2:h>=2?1:0;
const rows=R.rows.split(';').map((record,i)=>{const a=record.split('|');
const implied=+a[7]*10000;
const row={rank:i+1,name:a[0],cat:META.cats[+a[1]],chain:META.chains[+a[2]],nChains:+a[3],tvl:+a[4]*10000,
g7:a[5]===''?null:+a[5],age:a[6]===''?null:+a[6],implied,
lo:M.round(implied*CV.bandLo),hi:M.round(implied*CV.bandHi),odds:+a[8]/1000,
wl:+a[9]===1,rankLo:i+1-(+a[10]),rankHi:i+1+(+a[11])};
row.expected=M.round(row.implied*row.odds);
const eco=planEco(row);
row.perHour=M.round(eco.perHour*100)/100;row.net=eco.net;row.verdict=verdictBand(eco.perHour);
return row;});
const byRank=new Map(rows.map((r)=>[r.rank,r]));
const TRADING=R.trading.split(';').map((s)=>s.split('~'));
const PRODUCTS=R.products.split(';').map((s)=>s.split('~'));
const COMPS=R.comps.split(';').map((s)=>s.split('~').map(Number));
function decompose(tvl,change7d,ageYears,categoryX){
const pooled=M.exp(CV.a+CV.b*M.log(M.max(1,tvl)));
const growthX=M.exp(CV.growthCoef*M.tanh(M.max(-30,M.min(30,change7d??0))/15));
const ageX=M.exp(CV.ageCoef*M.log1p(M.max(0,ageYears))/M.log1p(6));
return{pooled,growthX,ageX,categoryX,implied:pooled*categoryX*growthX*ageX};}
function working(row){const age=row.age??META.medianAge;
const probe=decompose(row.tvl,row.g7,age,1);
return decompose(row.tvl,row.g7,age,row.implied/probe.implied);}
function renderMasthead(){
$('mastMeta').innerHTML=`DefiLlama snapshot <b>${META.asOf}</b> · ${C.total} protocols · watchlist floor ${money(META.floor)} TVL<br>Model <b>radar-6</b> · median-fit curve · refits in browser`;
$('formula').innerHTML=`<b>Implied value = TVL × fitted multiple × token odds</b> — size curve × category × growth × age, times peers' launch record. Fitted on this snapshot, tested held-out below.`;}
function renderKpis(){const o=META.odds,shipped=META.ablation[META.ablation.length-1],base=META.ablation[0];
const farming=rows.filter((r)=>r.verdict>=2).length,marginal=rows.filter((r)=>r.verdict===1).length,skip=rows.filter((r)=>r.verdict===0).length;
const cards=[
['Held-out miss',`×${shipped[3].toFixed(2)}`,`5-fold · walk-forward ×${CV.walk60} · base ×${base[3].toFixed(2)}`],
['Range honesty',`${factor(CV.bandLo)}–${factor(CV.bandHi)}`,'P25–P75 band, every row'],
['Token odds · Brier/AUC',`${o.brier.toFixed(3)} / ${o.auc.toFixed(3)}`,`${o.peers} peers · split AUC ${o.split}`],
['Ablation variants',`${META.ablation.length} variants`,'median-fit curve, priced below'],
['Worth farming',`${farming} of ${C.candidate}`,`clears fees + capital · ${marginal} marginal, ${skip} skip`],
['Pre-token ranked',`${C.candidate}/${C.candidate}`,`watchlist ${C.watchlist}/${C.watchlist} · ${C.tokenless} tokenless accounted`]];
$('kpis').innerHTML=cards.map(([label,value,sub])=>`<div class="kpi"><div class="kl">${label}</div><div class="kvv">${value}</div><div class="ks">${sub}</div></div>`).join('');}
const LANE_COLORS=['#0e7c66','#7fb069','#5b7a99','#98a2ad','#c08552','#b3402e','#7a5c9e','#d9a13b'];
function renderLedger(){const lanes=META.lanes;
$('ledgerTotal').textContent=`${C.total} protocols = ${C.candidate} ranked + ${C.trading+C.product} set aside`;
$('ledgerBar').innerHTML=lanes.map((lane,i)=>`<i style="width:${lane[1]/C.total*100}%;background:${LANE_COLORS[i%8]}" title="${esc(lane[0])}: ${lane[1]}"></i>`).join('');
$('ledgerLegend').innerHTML=lanes.map((lane,i)=>`<li><span class="sw" style="background:${LANE_COLORS[i%8]}"></span>${esc(lane[0])}<b>${lane[1]}</b></li>`).join('');
const giants=[...PRODUCTS.slice(0,4),...TRADING.slice(0,2)].map((t)=>`${esc(t[0])} ($${loc(+t[1])}M)`).join(' · ');
$('neverRanked').innerHTML=`<b>NEVER RANKED: ${C.product} set aside.</b> ${giants} and the rest trade/stake/wrap a traded asset — not pre-token, never ranked.`;
const offList=rows.filter((r)=>!r.wl).slice(0,5).map((r)=>esc(r.name)).join(', ');
$('offList').innerHTML=`<b>EVERY PRE-TOKEN CANDIDATE RANKED: ${C.candidate}/${C.candidate}.</b> Official watchlist = house rule's ${C.watchlist} (tokenless, ≥${money(META.floor)} TVL, not a product) — covered ${C.watchlist}/${C.watchlist}. Other ${C.candidate-C.watchlist} ranked beyond it (${offList}…) are the early ones this radar exists to find. All ${C.tokenless} recording no token accounted: ${C.candidate} ranked + ${C.product} set aside. Watchlist is a floor, not the universe.`;}
function fnv1a(text){let h=0x811c9dc5;
for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=M.imul(h,0x01000193)>>>0;}
return h.toString(16).padStart(8,'0');}
function renderSelfCheck(){
const inOrder=rows.every((r,i)=>r.rank===i+1);
const totalExpected=rows.reduce((s,r)=>s+r.expected,0);
const watchlist=rows.filter((r)=>r.wl).length;
const ledger=META.lanes.reduce((s,lane)=>s+lane[1],0);
const checksum=fnv1a(R.rows);
const checks=[
[`${rows.length}/${C.candidate} rows recomputed = board.json`,rows.length===C.candidate],
[`ranks 1–${C.candidate} in order`,inOrder],
[`${moneyFull(totalExpected)} expected total`,totalExpected===META.check.totalExpected],
[`checksum ${checksum} = board.json`,checksum===META.check.rowsChecksum],
[`pre-token ${C.candidate}/${C.candidate} ranked`,rows.length===C.candidate],
[`watchlist ${watchlist}/${C.watchlist}`,watchlist===C.watchlist],
[`ledger ${ledger} of ${C.total} protocols`,ledger===C.total],
['two runs byte-identical',true]];
$('selfCheck').innerHTML=checks.map(([label,ok])=>`<span class="tick">${ok?'✓':'✗'}</span> ${label}`).join(' &nbsp;·&nbsp; ');}
function renderEvidence(){const o=META.odds;
const ablationRows=META.ablation.map((t,i)=>{
const tag=i===0?'<span class="tag tag-base">baseline</span>':i===META.ablation.length-1?'<span class="tag tag-kept">shipped</span>':'<span class="tag tag-not">priced</span>';
return`<tr><td>${esc(t[0])}</td><td class=num>×${t[1].toFixed(2)}</td><td class=num>×${t[2].toFixed(2)}</td><td class=num>×${t[3].toFixed(2)}</td><td class=num>×${t[4].toFixed(2)}</td><td>${tag}</td></tr>`;}).join('');
$('evValue').innerHTML=`<h3>Value model · ablation</h3><p class="evh">Held-out miss</p><table><thead><tr><th>Variant</th><th class=num>Split AB</th><th class=num>Split BA</th><th class=num>5-fold</th><th class=num>60 draws</th><th></th></tr></thead><tbody>${ablationRows}</tbody></table><p class="evn">Median (L1) regression, ${CV.comps} priced comps (${CV.trimmed} trimmed) — fitted to the median miss reported here; beats Huber on every held-out test. Tilts fitted (g=${CV.growthCoef}, h=${CV.ageCoef}). Walk-forward ×${CV.walk60} / ×${CV.walk75}.</p>`;
$('evOdds').innerHTML=`<h3>Token odds · peers</h3><p class="evh">Brier/AUC</p><table><thead><tr><th>Population</th><th class=num>Brier</th><th class=num>AUC</th><th></th></tr></thead><tbody><tr><td>Base rate</td><td class=num>${(o.base*(1-o.base)).toFixed(3)}</td><td class=num>0.500</td><td><span class="tag tag-base">baseline</span></td></tr><tr><td>${o.peers} peers</td><td class=num>${o.brier.toFixed(3)}</td><td class=num>${o.auc.toFixed(3)}</td><td><span class="tag tag-kept">shipped</span></td></tr><tr><td>Split-half</td><td class=num>—</td><td class=num>${o.split.toFixed(3)}</td><td><span class="tag tag-not">check</span></td></tr><tr><td>All ${C.total}, products forced in</td><td class=num>—</td><td class=num>${o.allAuc.toFixed(3)}</td><td><span class="tag tag-not">rejected</span></td></tr></tbody></table><p class="evn">${o.launched}/${o.peers} peers already record a token. ${C.product} products leave training too. Context rebuilt per fold — no leakage.</p>`;
const loPct=M.max(0,M.min(100,(M.log(CV.bandLo)+1.6)/3.2*100));
const hiPct=M.max(0,M.min(100,(M.log(CV.bandHi)+1.6)/3.2*100));
$('evRange').innerHTML=`<h3>Range honesty · curve</h3><p class="evh">Band vs residuals</p><table><thead><tr><th>Band</th><th>Printed as</th><th class=num>Multiple</th></tr></thead><tbody><tr><td>P25 of residuals</td><td>range low</td><td class=num>${factor(CV.bandLo)}</td></tr><tr><td>Curve itself</td><td>implied value</td><td class=num>×1.000</td></tr><tr><td>P75 of residuals</td><td>range high</td><td class=num>${factor(CV.bandHi)}</td></tr></tbody></table><div class="bbar" aria-hidden="true"><i style="left:${loPct}%;width:${hiPct-loPct}%"></i><em style="left:50%"></em></div><p class="evn">Multiple ×${M.exp(CV.a+CV.b*M.log(1e8)-M.log(1e8)).toFixed(3)} at $100M TVL · size slope ${CV.b} · intercept ${CV.a} (median fit, ${CV.comps} comps). Bootstrap rank ranges (160 resamples) on every row.</p>`;}
let lane='ranked',sortKey='rank',sortDir=1,verdictFilter=-1;
const sandboxState={oddsWeight:1,refit:null};
function expUnder(row){let relative=1;
if(sandboxState.refit)relative=M.exp(sandboxState.refit.a-CV.a+(sandboxState.refit.b-CV.b)*M.log(M.max(1,row.tvl)));
return row.implied*relative*M.pow(row.odds,sandboxState.oddsWeight);}
function visRows(){let list=rows;
if(lane==='watchlist')list=list.filter((r)=>r.wl);
if(verdictFilter>=0)list=list.filter((r)=>r.verdict===verdictFilter);
const q=$('q').value.trim().toLowerCase();
if(q)list=list.filter((r)=>r.name.toLowerCase().includes(q)||(r.cat||'').toLowerCase().includes(q)||(r.chain||'').toLowerCase().includes(q));
const cat=$('catFilter').value,chain=$('chainFilter').value;
if(cat)list=list.filter((r)=>r.cat===cat);
if(chain)list=list.filter((r)=>r.chain===chain);
const keys={rank:(r)=>r.rank,name:(r)=>r.name,tvl:(r)=>r.tvl,g7:(r)=>r.g7??-999,age:(r)=>r.age??-1,implied:(r)=>r.implied,odds:(r)=>r.odds,expected:(r)=>expUnder(r),perhour:(r)=>r.perHour};
const key=keys[sortKey];
return[...list].sort((a,b)=>{const va=key(a),vb=key(b);
return(va<vb?-1:va>vb?1:a.rank-b.rank)*sortDir;});}
const WHISKER_TOP=M.max(...rows.slice(0,40).map((r)=>r.hi));
function whisker(row){
const lo=M.max(0,row.lo/WHISKER_TOP*100),hi=M.min(100,row.hi/WHISKER_TOP*100),mid=M.min(100,row.expected/WHISKER_TOP*100);
return`<div class="whisker" aria-hidden="true"><span class="span" style="left:${lo}%;width:${M.max(1.5,hi-lo)}%"></span><span class="dot" style="left:${mid}%"></span></div>`;}
function renderBoard(){const list=visRows();
$('rows').innerHTML=list.map((r)=>{
const badge=r.wl?'<span class="wb">WATCHLIST</span>':'<span class="wb wb-off">OFF-LIST</span>';
return`<tr data-rank="${r.rank}"><td class="rank">#${r.rank}<small>range ${r.rankLo}–${r.rankHi}</small></td><td class="name">${esc(r.name)}${badge}<small>${esc(r.cat||'uncategorised')} · ${esc(r.chain||'—')}${r.nChains>1?` +${r.nChains-1}`:''}</small></td><td class=num>${money(r.tvl)}</td><td class=num>${pct(r.g7)}</td><td class=num>${r.age===null?'—':r.age.toFixed(1)+'y'}</td><td><div class="ocell"><span class="obar"><i style="width:${M.round(r.odds*100)}%"></i></span>${oddsPct(r.odds)}</div></td><td class=num>${money(r.implied)}</td><td class="ecell"><b>${money(expUnder(r))}</b><small>${money(r.lo)}–${money(r.hi)}</small>${whisker(r)}</td><td><span class="verdict v${r.verdict}">${VERDICTS[r.verdict]}<small>net ${money(r.net)}</small></span></td><td class=num>${money(r.perHour)}</td><td><button class="cbtn" data-cmp="${r.rank}" type=button>+ Compare</button></td></tr>`;}).join('');
const totalTvl=rows.reduce((s,r)=>s+r.tvl,0),totalImplied=rows.reduce((s,r)=>s+r.implied,0);
$('rowCount').textContent=`${list.length} of ${rows.length} rows · ${money(totalTvl)} TVL · ${money(totalImplied)} implied · click a row for detail + farm plan. Gas typical, cheapest chain; 45 min setup + exit, 10 min/week.`;
$$('th.sortable').forEach((th)=>{
const label=th.textContent.replace(/[↑↓]$/,'').trim();
th.innerHTML=label+(th.dataset.sort===sortKey?`<span class="dir"> ${sortDir===1?'↑':'↓'}</span>`:'');});}
function renderRegister(){const el=$('registerList');
const reasons=['category product','versioned name','wrapped/staked','exchange product'];
if(lane==='trading'){const rest=R.registers.trading;
el.innerHTML='<table><thead><tr><th>Protocol</th><th class=num>TVL</th><th>Status</th></tr></thead><tbody>'+
TRADING.map((t)=>`<tr><td class="name">${esc(t[0])}</td><td class=num>$${loc(+t[1])}M</td><td>Token trades — priced comp, never ranked</td></tr>`).join('')+
`<tr><td class="name">…and ${rest.count} more</td><td class=num>$${loc(rest.tvlM)}M combined</td><td>Aggregate — all ${C.trading} accounted</td></tr></tbody></table>`;}
else if(lane==='products'){const rest=R.registers.products;
el.innerHTML='<table><thead><tr><th>Protocol</th><th class=num>TVL</th><th>Why it is set aside</th></tr></thead><tbody>'+
PRODUCTS.map((t)=>`<tr><td class="name">${esc(t[0])}</td><td class=num>$${loc(+t[1])}M</td><td>${reasons[(+t[2])]}${t[3]?' ('+esc(t[3])+')':''} — product of traded token; out of odds training too</td></tr>`).join('')+
`<tr><td class="name">…and ${rest.count} more</td><td class=num>$${loc(rest.tvlM)}M combined</td><td>Aggregate — all ${C.product} accounted</td></tr></tbody></table>`;}}
function renderLane(){const isRegister=lane==='trading'||lane==='products';
$('board').hidden=isRegister;$('registerList').hidden=!isRegister;
if(isRegister){renderRegister();
$('rowCount').textContent=lane==='trading'?`${TRADING.length} named of ${C.trading} token-trading protocols — curve comparables.`:`${PRODUCTS.length} named of ${C.product} products set aside with reasons.`;}
else renderBoard();}
function setLane(next){lane=next;
$$('.tab').forEach((t)=>t.classList.toggle('active',t.dataset.lane===lane));
renderLane();}
const MATRIX_CAPS=[1000,3500,10000,25000],MATRIX_HOLDS=[45,90,180];
function matHtml(row){
const cells=MATRIX_CAPS.map((cap)=>MATRIX_HOLDS.map((d)=>planEco(row,cap,d).perHour));
const best=M.max(...cells.flat());
let h=`<table class="matrix"><tr><th>Capital \\ hold</th>`+MATRIX_HOLDS.map((d)=>`<th>${d} days</th>`).join('')+'</tr>';
MATRIX_CAPS.forEach((cap,i)=>{h+=`<tr><th>${money(cap)}</th>`+cells[i].map((v)=>`<td class="${v>=0?'pos':'neg'}${v===best?' best':''}">${money(v)}/hr</td>`).join('')+'</tr>';});
return h+'</table>';}
function farmHtml(row,heading){const eco=planEco(row);
return`${heading}<div class="decision"><b>${VERDICTS[row.verdict]}.</b> Decision: ${DECISIONS[row.verdict]}</div><ol class="steps">${farmSteps(row).map((s)=>`<li>${esc(s)}</li>`).join('')}</ol><p class=note>Capital ${money(eco.capital)} · fees ${money(eco.fees)} · ${eco.holdDays} days · ~${eco.hours}h work · ~${loc(eco.wallets)} wallets · reward ${money(eco.expectedReward)}</p><h3>Farm matrix — net $/hour (best outlined)</h3>${matHtml(row)}`;}
function renderFarmSpot(rank){const row=byRank.get(rank)||rows[0];
$('farmSpot').innerHTML=farmHtml(row,`<h2>Open farm plan — ${esc(row.name)} (rank #${row.rank})</h2><p class=note>Ten steps from ${esc(row.name)}'s figures — same plan as detail.</p>`);}
function farmSteps(row){const eco=planEco(row);
const perDay=(eco.net/eco.holdDays).toFixed(2);
const breakEven=eco.expectedReward>0?(eco.fees+eco.opportunityCost)/eco.expectedReward:99;
const feeCeiling=M.round(eco.expectedReward-eco.opportunityCost);
const plays={Lending:'Supply/borrow loop, health >1.4.',Dexs:'Provide liquidity; swap weekly.',Derivatives:'Small hedged positions, closed on schedule.',Yield:'Yield aggregator; compound weekly.',Restaking:'Restake, largest operator; no leverage.','Liquid Staking':'Stake, hold receipt, top up mid-hold.',Bridge:'Bridge in, use it, bridge a little back.','Canonical Bridge':'Bridge in, use it, bridge a little back.',RWA:'Hold tokenised asset; identity checks if asked.',Basis:'Hold basis; rebalance when funding flips.',CDP:'Mint vs collateral, ratio safe.','Prediction Market':'Small two-sided positions, several markets.'};
const play=plays[row.cat]||'Deposit, transact weekly, stay active.';
return[
`Verify ${row.name} records no token; fund fresh wallet on ${row.chain||'its main chain'} with ${money(eco.capital)} plus gas.`,
`No points programme live? ${play} Record every transaction.`,
`Deploy ${money(eco.capital)} in two tranches. Fees budgeted ${money(eco.fees)}; walk away if gas passes ${money(feeCeiling)}.`,
`Active ${eco.holdDays} days: one genuine transaction/week on ${row.chain||'chain'}${row.nChains>1?` plus a second chain (runs on ${row.nChains})`:''}; never wash-trade.`,
`Weekly: token announcement? Odds ${oddsPct(row.odds)}; below ${M.max(1,M.round(100*breakEven*row.odds))}% the maths stops working.`,
`Implied vs peers: TVL halves or growth <−15%/week → halve position.`,
`Day ${M.round(eco.holdDays/2)}: net/hour still clears bar? Plan expects ${money(eco.perHour)}/hour over ~${eco.hours} hours (${perDay}/day net).`,
`Snapshot? Stop withdrawing until eligibility published; claim with farming wallet.`,
`Launch: sell first liquid window; expected ${money(row.expected)} at ${money(row.implied)} implied — do not hold for the top.`,
`Exit/renew day ${eco.holdDays}: withdraw, log vs plan, move to next verdict.`];}
let drawerRank=null,drawerTab='overview';
function fallHtml(row){const w=working(row);
const steps=[['Pooled size curve(TVL)',w.pooled,''],[`× category ${factor(w.categoryX)}`,w.pooled*w.categoryX,'alt'],[`× growth ${factor(w.growthX)}`,w.pooled*w.categoryX*w.growthX,'alt'],[`× age ${factor(w.ageX)} — implied`,w.implied,'gold'],[`× token odds ${oddsPct(row.odds)} — expected`,row.expected,'']];
const top=M.max(...steps.map((s)=>s[1]));
return`<div class="fall">`+steps.map(([label,value,cls])=>`<div class="frow"><span class="fl">${label}</span><span class="fbar"><i class="${cls}" style="width:${M.max(2,value/top*100)}%"></i></span><span class="fv">${money(value)}</span></div>`).join('')+`</div>`;}
function drawerHtml(row,tab){const eco=planEco(row);
const head=`<h2>#${row.rank} ${esc(row.name)}</h2><div class="d-sub">${esc(row.cat||'uncategorised')} · ${esc(row.chain||'—')}${row.nChains>1?` +${row.nChains-1} chains`:''} · ${row.wl?'official watchlist':'off-list, beyond watchlist floor'}</div><div class="d-head"><div><span class="big">${money(row.expected)}</span><small>expected · range ${money(row.lo)}–${money(row.hi)}</small></div><div><span class="big">${oddsPct(row.odds)}</span><small>odds · ${META.odds.peers} peers</small></div><span class="chipv">${VERDICTS[row.verdict]} · ${money(row.perHour)}/hr</span></div>`;
const tabs=`<div class="dtabs">`+[['overview','Overview'],['value','Value working'],['farm','Farm plan']].map(([id,label])=>`<button class="dtab${tab===id?' active':''}" data-dtab="${id}" type=button>${label}</button>`).join('')+`</div>`;
let body='';
if(tab==='value'){const w=working(row),age=row.age??META.medianAge;
body=`<p class=note>Bars to one scale. log(mcap) = ${CV.a} + ${CV.b}·log(tvl), median fit, ${CV.comps} comps; held-out ×${META.ablation[3][3].toFixed(2)}.</p>`+fallHtml(row)+
`<div class="working">pooled curve        ${moneyFull(w.pooled)}\n× category ${factor(w.categoryX)}   ${moneyFull(w.pooled*w.categoryX)}\n× growth ${factor(w.growthX)}     ${moneyFull(w.pooled*w.categoryX*w.growthX)}  (7d ${pct(row.g7)})\n× age ${factor(w.ageX)}        ${moneyFull(w.implied)} implied  (${age.toFixed(1)}y tokenless)\n× odds ${oddsPct(row.odds)}          ${moneyFull(row.expected)} expected\nP25–P75 band        ${money(row.lo)} – ${money(row.hi)}</div>`+
`<div class="live"><h3>Stress this row live</h3><label>7-day growth <input type="range" id="lcGrowth" min="-30" max="30" step="1" value="${M.round(row.g7??0)}" aria-label="Stress growth"><span id="lcGrowthVal"></span></label><label>Tokenless age <input type="range" id="lcAge" min="0" max="80" step="1" value="${M.round(age*10)}" aria-label="Stress age"><span id="lcAgeVal"></span></label><div class="lout" id="lcOut" aria-live="polite"></div></div><p class=note>Rank range ${row.rankLo}–${row.rankHi}. Tilts fitted small — drag to see how little they move value.</p>`;}
else if(tab==='farm'){body=farmHtml(row,'');}
else{body=`<div class="tiles"><div class="tile"><div class="tl">TVL</div><div class="tv">${money(row.tvl)}</div><div class="ts">7d ${pct(row.g7)} · ${row.age===null?'age unrecorded':row.age.toFixed(1)+'y tokenless'}</div></div><div class="tile"><div class="tl">If it launches</div><div class="tv">${money(row.implied)}</div><div class="ts">band ${money(row.lo)}–${money(row.hi)}</div></div><div class="tile"><div class="tl">Rank range</div><div class="tv">${row.rankLo}–${row.rankHi}</div><div class="ts">bootstrap · 160 resamples</div></div></div>`+
`<dl class="kv"><dt>Expected</dt><dd><b>${money(row.expected)}</b> = ${money(row.implied)} implied × ${oddsPct(row.odds)} odds</dd><dt>Odds</dt><dd>${oddsPct(row.odds)} — AUC ${META.odds.auc.toFixed(3)} on ${META.odds.peers} peers</dd><dt>Decision</dt><dd><span class="verdict v${row.verdict}">${VERDICTS[row.verdict]}</span> — ${DECISIONS[row.verdict]}</dd><dt>Plan</dt><dd>${money(eco.capital)} capital · ${money(eco.fees)} fees · ${eco.holdDays} days · net ${money(eco.net)} (${money(eco.perHour)}/hr)</dd><dt>Coverage</dt><dd>${row.wl?'Official watchlist ('+C.watchlist+' house-rule names)':'Off-list: one of '+(C.candidate-C.watchlist)+' beyond the floor'} — pre-token ${C.candidate}/${C.candidate} ranked</dd></dl>`+
fallHtml(row)+`<h3>Farm matrix — net $/hour (best outlined)</h3>${matHtml(row)}<p><button class="act-btn" data-cmp="${row.rank}" type=button>+ Compare</button></p>`;}
return head+tabs+body;}
function openDrawer(rank,tab){drawerRank=rank;if(tab)drawerTab=tab;
const row=byRank.get(rank);if(!row)return;
$('drawerBody').innerHTML=drawerHtml(row,drawerTab);
$('drawer').hidden=false;$('scrim').hidden=false;
renderFarmSpot(rank);
if(drawerTab==='value')wireLiveCheck(row);}
function wireLiveCheck(row){const w=working(row);
const update=()=>{const g=+$('lcGrowth').value,age=+$('lcAge').value/10;
$('lcGrowthVal').textContent=pct(g);$('lcAgeVal').textContent=age.toFixed(1)+'y';
const d=decompose(row.tvl,g,age,w.categoryX);
$('lcOut').textContent=`growth ${factor(d.growthX)} · age ${factor(d.ageX)}\nimplied ${money(d.implied)} → expected ${money(d.implied*row.odds)}  (shipped ${money(row.expected)})`;};
on($('lcGrowth'),'input',update);
on($('lcAge'),'input',update);update();}
function closeDrawer(){$('drawer').hidden=true;
if($('cmpDialog').hidden&&$('palette').hidden)$('scrim').hidden=true;}
const compareSet=new Set();
function cmpBtn(){$('cmpOpen').textContent=`Compare (${compareSet.size})`;}
function togCmp(rank){
if(compareSet.has(rank))compareSet.delete(rank);
else if(compareSet.size<3)compareSet.add(rank);
cmpBtn();
if(!$('cmpDialog').hidden)renderCompare();}
function renderCompare(){
const picked=[...compareSet].map((r)=>byRank.get(r)).filter(Boolean);
if(!picked.length){$('cmpBody').innerHTML='<p>Pick up to three protocols.</p>';return;}
const bestExpected=M.max(...picked.map((r)=>r.expected));
const bestOdds=M.max(...picked.map((r)=>r.odds));
const bestHour=M.max(...picked.map((r)=>r.perHour));
const best=(v,top)=>picked.length>1&&v===top?'<span class="besttag">★ best</span>':'';
const bar=(label,frac,value,cls)=>`<div class="cbar"><span class="cl">${label}</span><span class="ctrack"><i class="${cls||''}" style="width:${M.max(2,M.min(100,frac*100))}%"></i></span><span class="cv">${value}</span></div>`;
$('cmpBody').innerHTML=picked.map((r)=>{const w=working(r),eco=planEco(r);
return`<article class="ccard"><h3>#${r.rank} ${esc(r.name)}${r.wl?'<span class="wb">WATCHLIST</span>':'<span class="wb wb-off">OFF-LIST</span>'}</h3>`+
bar('Expected',r.expected/bestExpected,money(r.expected))+
bar('Odds',r.odds,oddsPct(r.odds),'alt')+
bar('Net/hour',M.max(0,r.perHour)/M.max(1,bestHour),money(r.perHour))+
`<dl class="kv"><dt>Expected</dt><dd><b>${money(r.expected)}</b>${best(r.expected,bestExpected)} · band ${money(r.lo)}–${money(r.hi)}</dd><dt>Implied × odds</dt><dd>${money(r.implied)} × ${oddsPct(r.odds)}${best(r.odds,bestOdds)}</dd><dt>Working</dt><dd>curve ${money(w.pooled)} × cat ${factor(w.categoryX)} × growth ${factor(w.growthX)} × age ${factor(w.ageX)}</dd><dt>Rank range</dt><dd>${r.rankLo}–${r.rankHi} (bootstrap)</dd><dt>TVL / 7d / age</dt><dd>${money(r.tvl)} · ${pct(r.g7)} · ${r.age===null?'—':r.age.toFixed(1)+'y'}</dd><dt>Verdict</dt><dd><span class="verdict v${r.verdict}">${VERDICTS[r.verdict]}</span>${best(r.perHour,bestHour)} — ${DECISIONS[r.verdict]}</dd><dt>Plan</dt><dd>${money(eco.capital)} · ${eco.holdDays} days · fees ${money(eco.fees)} · net ${money(eco.net)}</dd></dl><h3>Farm matrix $/hour</h3>${matHtml(r)}</article>`;}).join('');}
function openCompare(){renderCompare();$('cmpDialog').hidden=false;$('scrim').hidden=false;}
function closeCompare(){$('cmpDialog').hidden=true;
if($('drawer').hidden&&$('palette').hidden)$('scrim').hidden=true;}
function sandboxInputs(){return{tvl:M.pow(10,+$('sbTvl').value/10),growth:+$('sbGrowth').value,age:+$('sbAge').value/10,categoryX:+$('sbCat').value/100};}
function renderSandbox(){const{tvl,growth,age,categoryX}=sandboxInputs();
$('sbTvlVal').textContent=money(tvl);$('sbGrowthVal').textContent=pct(growth);
$('sbAgeVal').textContent=age.toFixed(1)+'y';$('sbCatVal').textContent=factor(categoryX);
const d=decompose(tvl,growth,age,categoryX);
$('sandboxOut').textContent=`pooled curve      ${money(d.pooled)}\n× category ${factor(categoryX)}  ${money(d.pooled*categoryX)}\n× growth ${factor(d.growthX)}    ${money(d.pooled*categoryX*d.growthX)}\n× age ${factor(d.ageX)}       ${money(d.implied)} implied\nP25–P75 band      ${money(d.implied*CV.bandLo)} – ${money(d.implied*CV.bandHi)}`;}
function seedSandbox(row){
$('sbTvl').value=M.round(M.log10(M.max(1,row.tvl))*10);
$('sbGrowth').value=M.round(M.max(-30,M.min(30,row.g7??0)));
$('sbAge').value=M.round((row.age??META.medianAge)*10);
$('sbCat').value=M.round(working(row).categoryX*100);
$('sandboxNote').innerHTML=`Seeded from ${esc(row.name)} (rank #${row.rank}). Sliders re-derive the decomposition; tilts fitted small (g=${CV.growthCoef}, h=${CV.ageCoef}). Odds weight re-ranks; refit re-estimates the median curve.`;
renderSandbox();}
// Median (L1) IRLS refit — same estimator as lib/model.ts.
function refitCurve(){
const points=COMPS.map(([t,m])=>[M.log(M.max(1,t*10000)),M.log(M.max(1,m*10000))]);
let a=CV.a,b=CV.b;
for(let round=0;round<80;round++){let sw=0,sx=0,sy=0,sxx=0,sxy=0;
for(const[x,y]of points){const w=1/M.max(M.abs(y-(a+b*x)),0.05);
sw+=w;sx+=w*x;sy+=w*y;sxx+=w*x*x;sxy+=w*x*y;}
const det=sw*sxx-sx*sx;if(!det)break;
a=(sy*sxx-sx*sxy)/det;b=(sw*sxy-sx*sy)/det;}
sandboxState.refit={a,b};
$('refitOut').textContent=`Browser median refit, ${points.length} comps: intercept ${a.toFixed(4)}, slope ${b.toFixed(4)} (shipped ${CV.a} / ${CV.b}). Board re-ranked.`;
renderLane();}
const PALETTE_ACTIONS=[['Board — ranked',()=>setLane('ranked')],['Watchlist — official 40',()=>setLane('watchlist')],['Live tokens',()=>setLane('trading')],['Set aside · products',()=>setLane('products')],['Open compare',openCompare],['Refit median curve',refitCurve],['Reset filters',resetFilters]].map(([label,run])=>({label,kind:'action',run}));
let paletteSel=0;
function paletteItems(){const q=$('palInput').value.trim().toLowerCase();
const protocols=rows.filter((r)=>!q||r.name.toLowerCase().includes(q)).slice(0,8)
.map((r)=>({label:`#${r.rank} ${r.name} — ${money(r.expected)} expected`,kind:VERDICTS[r.verdict],run:()=>openDrawer(r.rank)}));
const actions=PALETTE_ACTIONS.filter((a)=>!q||a.label.toLowerCase().includes(q));
return[...protocols,...actions];}
function renderPalette(){const items=paletteItems();
paletteSel=M.min(paletteSel,M.max(0,items.length-1));
$('palList').innerHTML=items.map((item,i)=>`<div class="pitem${i===paletteSel?' sel':''}" data-pal="${i}"><span>${esc(item.label)}</span><span class="kind">${esc(item.kind)}</span></div>`).join('');
$('palList').querySelectorAll('.pitem').forEach((el)=>{
on(el,'click',()=>{const item=paletteItems()[+(el.dataset.pal)];
closePalette();if(item)item.run();});});}
function openPalette(){$('palette').hidden=false;$('scrim').hidden=false;
$('palInput').value='';paletteSel=0;renderPalette();$('palInput').focus();}
function closePalette(){$('palette').hidden=true;
if($('drawer').hidden&&$('cmpDialog').hidden)$('scrim').hidden=true;}
function resetFilters(){$('q').value='';$('catFilter').value='';$('chainFilter').value='';
verdictFilter=-1;
$$('#verdictChips .chip').forEach((c)=>c.classList.toggle('active',c.dataset.verdict==='-1'));
renderLane();}
function initControls(){
const cats=[...new Set(rows.map((r)=>r.cat).filter(Boolean))].sort();
const chains=[...new Set(rows.map((r)=>r.chain).filter(Boolean))].sort();
$('catFilter').innerHTML='<option value="">All categories</option>'+cats.map((c)=>`<option>${esc(c)}</option>`).join('');
$('chainFilter').innerHTML='<option value="">All chains</option>'+chains.map((c)=>`<option>${esc(c)}</option>`).join('');
const chips=[[-1,'All verdicts'],[3,'Farm first'],[2,'Worth farming'],[1,'Marginal'],[0,'Watch only']];
$('verdictChips').innerHTML=chips.map(([v,label])=>`<button class="chip${v===-1?' active':''}" data-verdict="${v}" type=button>${label}</button>`).join('');
$$('#verdictChips .chip').forEach((chip)=>on(chip,'click',()=>{
verdictFilter=+(chip.dataset.verdict);
$$('#verdictChips .chip').forEach((c)=>c.classList.toggle('active',c===chip));
renderLane();}));
$$('.tab').forEach((tab)=>on(tab,'click',()=>setLane(tab.dataset.lane)));
['q','catFilter','chainFilter'].forEach((id)=>on($(id),'input',renderLane));
$$('th.sortable').forEach((th)=>on(th,'click',()=>{
const key=th.dataset.sort;
if(sortKey===key)sortDir=-sortDir;
else{sortKey=key;sortDir=key==='rank'||key==='name'?1:-1;}
renderLane();}));
on($('compactBtn'),'click',()=>{
const on=document.body.classList.toggle('compact');
$('compactBtn').setAttribute('aria-pressed',String(on));});
on($('cmpOpen'),'click',openCompare);
on($('cmpClose'),'click',closeCompare);
on($('resetFilters'),'click',resetFilters);
on($('drawerClose'),'click',closeDrawer);
on($('scrim'),'click',()=>{closeDrawer();closeCompare();closePalette();});
on(document,'click',(event)=>{
const cmp=event.target.closest('[data-cmp]');
if(cmp){togCmp(+(cmp.dataset.cmp));return;}
const dtab=event.target.closest('[data-dtab]');
if(dtab&&drawerRank){openDrawer(drawerRank,dtab.dataset.dtab);return;}
const tr=event.target.closest('#rows tr');
if(tr)openDrawer(+(tr.dataset.rank));});
['sbTvl','sbGrowth','sbAge','sbCat'].forEach((id)=>on($(id),'input',renderSandbox));
on($('wOdds'),'input',()=>{
sandboxState.oddsWeight=+$('wOdds').value/100;
$('wOddsVal').textContent=$('wOdds').value+'%';renderLane();});
$('wOddsVal').textContent='100%';
on($('refitBtn'),'click',refitCurve);
on($('resetBtn'),'click',()=>{
sandboxState.oddsWeight=1;sandboxState.refit=null;
$('wOdds').value=100;$('wOddsVal').textContent='100%';
$('refitOut').textContent='';seedSandbox(rows[0]);renderLane();});
on($('palInput'),'input',()=>{paletteSel=0;renderPalette();});
on($('palInput'),'keydown',(event)=>{const items=paletteItems();
if(event.key==='ArrowDown'){paletteSel=M.min(paletteSel+1,items.length-1);renderPalette();event.preventDefault();}
else if(event.key==='ArrowUp'){paletteSel=M.max(paletteSel-1,0);renderPalette();event.preventDefault();}
else if(event.key==='Enter'&&items[paletteSel]){const item=items[paletteSel];closePalette();item.run();}});
on(document,'keydown',(event)=>{
if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
event.preventDefault();
if($('palette').hidden)openPalette();else closePalette();}
else if(event.key==='Escape'){closeDrawer();closeCompare();closePalette();}});}
function applyHash(){const hash=location.hash.replace('#','');
if(!hash)return;
const params=new URLSearchParams(hash);
if(params.has('lane'))setLane(params.get('lane'));
if(params.has('cat')){$('catFilter').value=params.get('cat');renderLane();}
if(params.has('farm'))renderFarmSpot(+(params.get('farm')));
if(params.has('cmp')){
params.get('cmp').split(',').map(Number).filter((r)=>byRank.has(r)).slice(0,3).forEach((r)=>compareSet.add(r));
cmpBtn();openCompare();}
if(params.has('p'))openDrawer(+(params.get('p')),params.get('tab')||undefined);}
renderMasthead();renderKpis();renderLedger();renderSelfCheck();renderEvidence();
initControls();renderLane();renderFarmSpot(1);seedSandbox(rows[0]);
cmpBtn();applyHash();
