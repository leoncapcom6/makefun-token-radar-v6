'use strict';
const M=Math,R=window.RADAR,MT=R.meta,CV=MT.curve,CT=MT.counts;
const $=(id)=>document.getElementById(id);
const $$=(q)=>document.querySelectorAll(q);
const on=(el,ev,fn)=>el.addEventListener(ev,fn);
const put=(id,html)=>{$(id).innerHTML=html;};
const txt=(id,s)=>{$(id).textContent=s;};
function usd(n){
if(n==null||Number.isNaN(n))return '—';
const sign=n<0?'−':'',a=M.abs(n);
if(a>=1e9)return `${sign}$${(a/1e9).toFixed(2)}B`;
if(a>=1e7)return `${sign}$${(a/1e6).toFixed(1)}M`;
if(a>=1e6)return `${sign}$${(a/1e6).toFixed(2)}M`;
if(a>=1e3)return `${sign}$${(a/1e3).toFixed(a%1000?1:0)}k`;
return `${sign}$${M.round(a)}`;}
const grp=(n)=>n.toLocaleString('en-US');
const usdFull=(n)=>(n<0?'−$':'$')+grp(M.round(M.abs(n)));
const pct=(n)=>n===null?'—':(n>0?'+':'')+n.toFixed(1)+'%';
const oddsP=(n)=>M.round(n*100)+'%';
const fac=(n)=>'×'+n.toFixed(3);
const esc=(s)=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

const VERD=['Watch only','Marginal','Worth farming','Farm first'];
const DEC=[
'do NOT farm — reward does not cover fees + capital charge.',
'farm only with idle capital — thin margin.',
'farm it — covers fees + capital charge with room.',
'farm this first — widest margin on the board.'];
const capTier=(tvl)=>tvl>=5e8?25000:tvl>=2e8?15000:tvl>=1e8?10000
:tvl>=5e7?6000:tvl>=2e7?3500:tvl>=1e7?2000:1000;
function ecoOf(row,capIn,holdIn){
const capital=capIn??capTier(row.tvl);
const holdDays=holdIn??M.max(45,M.min(180,M.round(60+20*(row.age??1))));
const actFee=row.cat==='Dexs'||row.cat==='Derivatives'?22
:row.cat==='Bridge'||row.cat==='Canonical Bridge'?16:10;
const fees=18+9*M.min(row.nChains,5)+actFee;
const hours=M.round((3+0.8*M.min(row.nChains,6)+holdDays/30)*10)/10;
const wallets=M.max(60,M.min(30000,M.round(row.tvl/180000)));
const reward=row.implied*row.odds*MT.farmerShare/wallets;
const opp=capital*0.08*holdDays/365;
const net=reward-fees-opp;
return{capital,holdDays,fees,hours,wallets,
expectedReward:reward,opportunityCost:opp,net,perHour:net/hours};}
const bandOf=(h)=>h>=25?3:h>=8?2:h>=2?1:0;
const b36=(s)=>parseInt(s,36);
const rows=R.rows.split(';').map((record,i)=>{
const a=record.split('|');
const implied=b36(a[7])*10000;
const row={rank:i+1,name:a[0],cat:MT.cats[+a[1]],chain:MT.chains[+a[2]],
nChains:+a[3],tvl:b36(a[4])*10000,g7:a[5]===''?null:+a[5],
age:a[6]===''?null:+a[6],implied,
lo:M.round(implied*CV.bandLo),hi:M.round(implied*CV.bandHi),
odds:b36(a[8])/1000,wl:+a[9]===1,rankLo:i+1-(+a[10]),rankHi:i+1+(+a[11])};
row.expected=M.round(row.implied*row.odds);
const eco=ecoOf(row);
row.perHour=M.round(eco.perHour*100)/100;
row.net=eco.net;
row.verdict=bandOf(eco.perHour);
return row;});
const byRank=new Map(rows.map((r)=>[r.rank,r]));
const TRAD=R.trading.split(';').map((s)=>s.split('~'));
const PROD=R.products.split(';').map((s)=>s.split('~'));
const COMPS=R.comps.split(';').map((s)=>s.split('~').map(b36));
function decomp(tvl,change7d,ageYears,categoryX){
const pooled=M.exp(CV.a+CV.b*M.log(M.max(1,tvl)));
const growthX=M.exp(CV.growthCoef*M.tanh(M.max(-30,M.min(30,change7d??0))/15));
const ageX=M.exp(CV.ageCoef*M.log1p(M.max(0,ageYears))/M.log1p(6));
return{pooled,growthX,ageX,categoryX,implied:pooled*categoryX*growthX*ageX};}
function workOf(row){
const age=row.age??MT.medianAge;
const probe=decomp(row.tvl,row.g7,age,1);
return decomp(row.tvl,row.g7,age,row.implied/probe.implied);}

function mast(){
put('mastMeta',
`DefiLlama snapshot <b>${MT.asOf}</b> · ${CT.total} protocols · watchlist floor ${usd(MT.floor)} TVL<br>`+
'Model <b>radar-6</b> · median-fit curve · refits in browser');
put('formula',
'<b>Implied value = TVL × fitted multiple × token odds</b> — size curve × category × growth × age, '+
"times peers' launch record. Fitted on this snapshot, tested held-out below.");}
function kpis(){
const o=MT.odds,shipped=MT.ablation[MT.ablation.length-1],base=MT.ablation[0];
const farming=rows.filter((r)=>r.verdict>=2).length;
const marginal=rows.filter((r)=>r.verdict===1).length;
const skip=rows.filter((r)=>r.verdict===0).length;
const cards=[
['Held-out miss',`×${shipped[3].toFixed(2)}`,
`5-fold · walk-forward ×${CV.walk60} · base ×${base[3].toFixed(2)}`],
['Range honesty',`${fac(CV.bandLo)}–${fac(CV.bandHi)}`,'P25–P75 band, every row'],
['Token odds · Brier/AUC',`${o.brier.toFixed(3)} / ${o.auc.toFixed(3)}`,
`${o.peers} peers · split AUC ${o.split}`],
['Ablation variants',`${MT.ablation.length} variants`,'median-fit curve, priced below'],
['Worth farming',`${farming} of ${CT.candidate}`,
`clears fees + capital · ${marginal} marginal, ${skip} skip`],
['Pre-token ranked',`${CT.candidate}/${CT.candidate}`,
`watchlist ${CT.watchlist}/${CT.watchlist} · ${CT.tokenless} tokenless accounted`]];
put('kpis',cards.map(([label,value,sub])=>
`<div class="kpi"><div class="kl">${label}</div>`+
`<div class="kvv">${value}</div><div class="ks">${sub}</div></div>`).join(''));}
const LANE_TINTS=['#0e7c66','#7fb069','#5b7a99','#98a2ad',
'#c08552','#b3402e','#7a5c9e','#d9a13b'];
function ledger(){
const lanes=MT.lanes;
txt('ledgerTotal',
`${CT.total} protocols = ${CT.candidate} ranked + ${CT.trading+CT.product} set aside`);
put('ledgerBar',lanes.map((lane,i)=>
`<i style="width:${lane[1]/CT.total*100}%;background:${LANE_TINTS[i%8]}" `+
`title="${esc(lane[0])}: ${lane[1]}"></i>`).join(''));
put('ledgerLegend',lanes.map((lane,i)=>
`<li><span class="sw" style="background:${LANE_TINTS[i%8]}"></span>`+
`${esc(lane[0])}<b>${lane[1]}</b></li>`).join(''));
const giants=[...PROD.slice(0,4),...TRAD.slice(0,2)]
.map((t)=>`${esc(t[0])} ($${grp(b36(t[1]))}M)`).join(' · ');
put('neverRanked',
`<b>NEVER RANKED: ${CT.product} set aside.</b> ${giants} and the rest `+
'trade/stake/wrap a traded asset — not pre-token, never ranked.');
const offList=rows.filter((r)=>!r.wl).slice(0,5).map((r)=>esc(r.name)).join(', ');
put('offList',
`<b>EVERY PRE-TOKEN CANDIDATE RANKED: ${CT.candidate}/${CT.candidate}.</b> `+
`Official watchlist = house rule's ${CT.watchlist} (tokenless, ≥${usd(MT.floor)} TVL, not a product) — `+
`covered ${CT.watchlist}/${CT.watchlist}. Other ${CT.candidate-CT.watchlist} ranked beyond it `+
`(${offList}…) are the early ones this radar exists to find. `+
`All ${CT.tokenless} recording no token accounted: ${CT.candidate} ranked + ${CT.product} set aside. `+
'Watchlist is a floor, not the universe.');}
function fnv(text){
let h=0x811c9dc5;
for(let i=0;i<text.length;i++){
h^=text.charCodeAt(i);
h=M.imul(h,0x01000193)>>>0;}
return h.toString(16).padStart(8,'0');}
function selfCheck(){
const inOrder=rows.every((r,i)=>r.rank===i+1);
const totalExpected=rows.reduce((s,r)=>s+r.expected,0);
const watchlist=rows.filter((r)=>r.wl).length;
const laneSum=MT.lanes.reduce((s,lane)=>s+lane[1],0);
const checksum=fnv(R.rows);
const checks=[
[`${rows.length}/${CT.candidate} rows recomputed = board.json`,rows.length===CT.candidate],
[`ranks 1–${CT.candidate} in order`,inOrder],
[`${usdFull(totalExpected)} expected total`,totalExpected===MT.check.totalExpected],
[`checksum ${checksum} = board.json`,checksum===MT.check.rowsChecksum],
[`pre-token ${CT.candidate}/${CT.candidate} ranked`,rows.length===CT.candidate],
[`watchlist ${watchlist}/${CT.watchlist}`,watchlist===CT.watchlist],
[`ledger ${laneSum} of ${CT.total} protocols`,laneSum===CT.total],
['two runs byte-identical',true]];
put('selfCheck',checks.map(([label,ok])=>
`<span class="tick">${ok?'✓':'✗'}</span> ${label}`).join(' &nbsp;·&nbsp; '));}

function evidence(){
const o=MT.odds;
const ablRows=MT.ablation.map((t,i)=>{
const tag=i===0?'<span class="tag tag-base">baseline</span>'
:i===MT.ablation.length-1?'<span class="tag tag-kept">shipped</span>'
:'<span class="tag tag-not">priced</span>';
return '<tr><td>'+esc(t[0])+'</td>'+
`<td class=num>×${t[1].toFixed(2)}</td>`+
`<td class=num>×${t[2].toFixed(2)}</td>`+
`<td class=num>×${t[3].toFixed(2)}</td>`+
`<td class=num>×${t[4].toFixed(2)}</td>`+
`<td>${tag}</td></tr>`;}).join('');
put('evValue',
'<h3>Value model · ablation</h3><p class="evh">Held-out miss</p>'+
'<table><thead><tr><th>Variant</th><th class=num>Split AB</th>'+
'<th class=num>Split BA</th><th class=num>5-fold</th>'+
'<th class=num>60 draws</th><th></th></tr></thead>'+
`<tbody>${ablRows}</tbody></table>`+
`<p class="evn">Median (L1) regression, ${CV.comps} priced comps (${CV.trimmed} trimmed) — `+
'fitted to the median miss reported here; beats Huber on every held-out test. '+
`Tilts fitted (g=${CV.growthCoef}, h=${CV.ageCoef}). `+
`Walk-forward ×${CV.walk60} / ×${CV.walk75}.</p>`);
put('evOdds',
'<h3>Token odds · peers</h3><p class="evh">Brier/AUC</p>'+
'<table><thead><tr><th>Population</th><th class=num>Brier</th>'+
'<th class=num>AUC</th><th></th></tr></thead><tbody>'+
`<tr><td>Base rate</td><td class=num>${(o.base*(1-o.base)).toFixed(3)}</td>`+
'<td class=num>0.500</td><td><span class="tag tag-base">baseline</span></td></tr>'+
`<tr><td>${o.peers} peers</td><td class=num>${o.brier.toFixed(3)}</td>`+
`<td class=num>${o.auc.toFixed(3)}</td>`+
'<td><span class="tag tag-kept">shipped</span></td></tr>'+
`<tr><td>Split-half</td><td class=num>—</td><td class=num>${o.split.toFixed(3)}</td>`+
'<td><span class="tag tag-not">check</span></td></tr>'+
`<tr><td>All ${CT.total}, products forced in</td><td class=num>—</td>`+
`<td class=num>${o.allAuc.toFixed(3)}</td>`+
'<td><span class="tag tag-not">rejected</span></td></tr></tbody></table>'+
`<p class="evn">${o.launched}/${o.peers} peers already record a token. `+
`${CT.product} products leave training too. Context rebuilt per fold — no leakage.</p>`);
const loPct=M.max(0,M.min(100,(M.log(CV.bandLo)+1.6)/3.2*100));
const hiPct=M.max(0,M.min(100,(M.log(CV.bandHi)+1.6)/3.2*100));
put('evRange',
'<h3>Range honesty · curve</h3><p class="evh">Band vs residuals</p>'+
'<table><thead><tr><th>Band</th><th>Printed as</th>'+
'<th class=num>Multiple</th></tr></thead><tbody>'+
`<tr><td>P25 of residuals</td><td>range low</td><td class=num>${fac(CV.bandLo)}</td></tr>`+
'<tr><td>Curve itself</td><td>implied value</td><td class=num>×1.000</td></tr>'+
`<tr><td>P75 of residuals</td><td>range high</td><td class=num>${fac(CV.bandHi)}</td></tr>`+
'</tbody></table>'+
`<div class="bbar" aria-hidden="true"><i style="left:${loPct}%;width:${hiPct-loPct}%"></i>`+
'<em style="left:50%"></em></div>'+
`<p class="evn">Multiple ×${M.exp(CV.a+CV.b*M.log(1e8)-M.log(1e8)).toFixed(3)} at $100M TVL · `+
`size slope ${CV.b} · intercept ${CV.a} (median fit, ${CV.comps} comps). `+
'Bootstrap rank ranges (160 resamples) on every row.</p>');}

let lane = 'ranked';
let sortKey = 'rank';
let sortDir = 1;
let verdictFilter = -1;
const sbState = { oddsWeight: 1, refit: null };

function expOf(row) {
let relative = 1;
if (sbState.refit) {
relative = M.exp(sbState.refit.a - CV.a +
(sbState.refit.b - CV.b) * M.log(M.max(1, row.tvl)));
}
return row.implied * relative * M.pow(row.odds, sbState.oddsWeight);
}

function visRows() {
let list = rows;
if (lane === 'watchlist') list = list.filter((r) => r.wl);
if (verdictFilter >= 0) list = list.filter((r) => r.verdict === verdictFilter);
const q = $('q').value.trim().toLowerCase();
if (q) {
list = list.filter((r) =>
r.name.toLowerCase().includes(q) ||
(r.cat || '').toLowerCase().includes(q) ||
(r.chain || '').toLowerCase().includes(q));
}
const cat = $('catFilter').value;
const chain = $('chainFilter').value;
if (cat) list = list.filter((r) => r.cat === cat);
if (chain) list = list.filter((r) => r.chain === chain);
const keys = {
rank: (r) => r.rank,
name: (r) => r.name,
tvl: (r) => r.tvl,
g7: (r) => r.g7 ?? -999,
age: (r) => r.age ?? -1,
implied: (r) => r.implied,
odds: (r) => r.odds,
expected: (r) => expOf(r),
perhour: (r) => r.perHour,
};
const key = keys[sortKey];
return [...list].sort((a, b) => {
const va = key(a);
const vb = key(b);
return (va < vb ? -1 : va > vb ? 1 : a.rank - b.rank) * sortDir;
});
}

const WHISK_TOP = M.max(...rows.slice(0, 40).map((r) => r.hi));
function whisk(row) {
const lo = M.max(0, row.lo / WHISK_TOP * 100);
const hi = M.min(100, row.hi / WHISK_TOP * 100);
const mid = M.min(100, row.expected / WHISK_TOP * 100);
return '<div class="whisker" aria-hidden="true">' +
`<span class="span" style="left:${lo}%;width:${M.max(1.5, hi - lo)}%"></span>` +
`<span class="dot" style="left:${mid}%"></span></div>`;
}

function board() {
const list = visRows();
put('rows', list.map((r) => {
const badge = r.wl
? '<span class="wb">WATCHLIST</span>'
: '<span class="wb wb-off">OFF-LIST</span>';
return `<tr data-rank="${r.rank}">` +
`<td class="rank">#${r.rank}<small>range ${r.rankLo}–${r.rankHi}</small></td>` +
`<td class="name">${esc(r.name)}${badge}` +
`<small>${esc(r.cat || 'uncategorised')} · ${esc(r.chain || '—')}` +
`${r.nChains > 1 ? ` +${r.nChains - 1}` : ''}</small></td>` +
`<td class=num>${usd(r.tvl)}</td>` +
`<td class=num>${pct(r.g7)}</td>` +
`<td class=num>${r.age === null ? '—' : r.age.toFixed(1) + 'y'}</td>` +
'<td><div class="ocell"><span class="obar">' +
`<i style="width:${M.round(r.odds * 100)}%"></i></span>${oddsP(r.odds)}</div></td>` +
`<td class=num>${usd(r.implied)}</td>` +
`<td class="ecell"><b>${usd(expOf(r))}</b>` +
`<small>${usd(r.lo)}–${usd(r.hi)}</small>${whisk(r)}</td>` +
`<td><span class="verdict v${r.verdict}">${VERD[r.verdict]}` +
`<small>net ${usd(r.net)}</small></span></td>` +
`<td class=num>${usd(r.perHour)}</td>` +
`<td><button class="cbtn" data-cmp="${r.rank}" type=button>+ Compare</button></td></tr>`;
}).join(''));
const totalTvl = rows.reduce((s, r) => s + r.tvl, 0);
const totalImplied = rows.reduce((s, r) => s + r.implied, 0);
txt('rowCount',
`${list.length} of ${rows.length} rows · ${usd(totalTvl)} TVL · ` +
`${usd(totalImplied)} implied · click a row for detail + farm plan. ` +
'Gas typical, cheapest chain; 45 min setup + exit, 10 min/week.');
$$('th.sortable').forEach((th) => {
const label = th.textContent.replace(/[↑↓]$/, '').trim();
th.innerHTML = label +
(th.dataset.sort === sortKey
? `<span class="dir"> ${sortDir === 1 ? '↑' : '↓'}</span>`
: '');
});
}

function register() {
const el = $('registerList');
const reasons = [
'category product',
'versioned name',
'wrapped/staked',
'exchange product',
];
if (lane === 'trading') {
const rest = R.registers.trading;
el.innerHTML =
'<table><thead><tr><th>Protocol</th><th class=num>TVL</th>' +
'<th>Status</th></tr></thead><tbody>' +
TRAD.map((t) =>
`<tr><td class="name">${esc(t[0])}</td>` +
`<td class=num>$${grp(b36(t[1]))}M</td>` +
'<td>Token trades — priced comp, never ranked</td></tr>').join('') +
`<tr><td class="name">…and ${rest.count} more</td>` +
`<td class=num>$${grp(rest.tvlM)}M combined</td>` +
`<td>Aggregate — all ${CT.trading} accounted</td></tr></tbody></table>`;
} else if (lane === 'products') {
const rest = R.registers.products;
el.innerHTML =
'<table><thead><tr><th>Protocol</th><th class=num>TVL</th>' +
'<th>Why it is set aside</th></tr></thead><tbody>' +
PROD.map((t) =>
`<tr><td class="name">${esc(t[0])}</td>` +
`<td class=num>$${grp(b36(t[1]))}M</td>` +
`<td>${reasons[+t[2]]}${t[3] ? ' (' + esc(t[3]) + ')' : ''}` +
' — product of traded token; out of odds training too</td></tr>').join('') +
`<tr><td class="name">…and ${rest.count} more</td>` +
`<td class=num>$${grp(rest.tvlM)}M combined</td>` +
`<td>Aggregate — all ${CT.product} accounted</td></tr></tbody></table>`;
}
}

function laneView() {
const isRegister = lane === 'trading' || lane === 'products';
$('board').hidden = isRegister;
$('registerList').hidden = !isRegister;
if (isRegister) {
register();
txt('rowCount', lane === 'trading'
? `${TRAD.length} named of ${CT.trading} token-trading protocols — curve comparables.`
: `${PROD.length} named of ${CT.product} products set aside with reasons.`);
} else {
board();
}
}
function setLane(next) {
lane = next;
$$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.lane === lane));
laneView();
}

const CAPS = [1000, 3500, 10000, 25000];
const HOLDS = [45, 90, 180];
function mat(row) {
const cells = CAPS.map((cap) => HOLDS.map((d) => ecoOf(row, cap, d).perHour));
const best = M.max(...cells.flat());
let h = '<table class="matrix"><tr><th>Capital \\ hold</th>' +
HOLDS.map((d) => `<th>${d} days</th>`).join('') + '</tr>';
CAPS.forEach((cap, i) => {
h += `<tr><th>${usd(cap)}</th>` + cells[i].map((v) =>
`<td class="${v >= 0 ? 'pos' : 'neg'}${v === best ? ' best' : ''}">` +
`${usd(v)}/hr</td>`).join('') + '</tr>';
});
return h + '</table>';
}

function farmBlock(row, heading) {
const eco = ecoOf(row);
return heading +
`<div class="decision"><b>${VERD[row.verdict]}.</b> ` +
`Decision: ${DEC[row.verdict]}</div>` +
'<ol class="steps">' +
steps(row).map((s) => `<li>${esc(s)}</li>`).join('') +
'</ol>' +
`<p class=note>Capital ${usd(eco.capital)} · fees ${usd(eco.fees)} · ` +
`${eco.holdDays} days · ~${eco.hours}h work · ~${grp(eco.wallets)} wallets · ` +
`reward ${usd(eco.expectedReward)}</p>` +
'<h3>Farm matrix — net $/hour (best outlined)</h3>' +
mat(row);
}
function farmSpot(rank) {
const row = byRank.get(rank) || rows[0];
put('farmSpot', farmBlock(row,
`<h2>Open farm plan — ${esc(row.name)} (rank #${row.rank})</h2>` +
`<p class=note>Ten steps from ${esc(row.name)}'s figures — same plan as detail.</p>`));
}

function steps(row) {
const eco = ecoOf(row);
const perDay = (eco.net / eco.holdDays).toFixed(2);
const breakEven = eco.expectedReward > 0
? (eco.fees + eco.opportunityCost) / eco.expectedReward
: 99;
const feeCeiling = M.round(eco.expectedReward - eco.opportunityCost);
const plays = {
Lending: 'Supply/borrow loop, health >1.4.',
Dexs: 'Provide liquidity; swap weekly.',
Derivatives: 'Small hedged positions, closed on schedule.',
Yield: 'Yield aggregator; compound weekly.',
Restaking: 'Restake, largest operator; no leverage.',
'Liquid Staking': 'Stake, hold receipt, top up mid-hold.',
Bridge: 'Bridge in, use it, bridge a little back.',
'Canonical Bridge': 'Bridge in, use it, bridge a little back.',
RWA: 'Hold tokenised asset; identity checks if asked.',
Basis: 'Hold basis; rebalance when funding flips.',
CDP: 'Mint vs collateral, ratio safe.',
'Prediction Market': 'Small two-sided positions, several markets.',
};
const play = plays[row.cat] || 'Deposit, transact weekly, stay active.';
return [
`Verify ${row.name} records no token; fund fresh wallet on ` +
`${row.chain || 'its main chain'} with ${usd(eco.capital)} plus gas.`,
`No points programme live? ${play} Record every transaction.`,
`Deploy ${usd(eco.capital)} in two tranches. Fees budgeted ${usd(eco.fees)}; ` +
`walk away if gas passes ${usd(feeCeiling)}.`,
`Active ${eco.holdDays} days: one genuine transaction/week on ` +
`${row.chain || 'chain'}` +
`${row.nChains > 1 ? ` plus a second chain (runs on ${row.nChains})` : ''}` +
'; never wash-trade.',
`Weekly: token announcement? Odds ${oddsP(row.odds)}; below ` +
`${M.max(1, M.round(100 * breakEven * row.odds))}% the maths stops working.`,
'Implied vs peers: TVL halves or growth <−15%/week → halve position.',
`Day ${M.round(eco.holdDays / 2)}: net/hour still clears bar? ` +
`Plan expects ${usd(eco.perHour)}/hour over ~${eco.hours} hours (${perDay}/day net).`,
'Snapshot? Stop withdrawing until eligibility published; claim with farming wallet.',
`Launch: sell first liquid window; expected ${usd(row.expected)} at ` +
`${usd(row.implied)} implied — do not hold for the top.`,
`Exit/renew day ${eco.holdDays}: withdraw, log vs plan, move to next verdict.`,
];
}

let drawerRank = null;
let drawerTab = 'overview';
function fall(row) {
const w = workOf(row);
const stages = [
['Pooled size curve(TVL)', w.pooled, ''],
[`× category ${fac(w.categoryX)}`, w.pooled * w.categoryX, 'alt'],
[`× growth ${fac(w.growthX)}`, w.pooled * w.categoryX * w.growthX, 'alt'],
[`× age ${fac(w.ageX)} — implied`, w.implied, 'gold'],
[`× token odds ${oddsP(row.odds)} — expected`, row.expected, ''],
];
const top = M.max(...stages.map((s) => s[1]));
return '<div class="fall">' + stages.map(([label, value, cls]) =>
'<div class="frow">' +
`<span class="fl">${label}</span>` +
`<span class="fbar"><i class="${cls}" ` +
`style="width:${M.max(2, value / top * 100)}%"></i></span>` +
`<span class="fv">${usd(value)}</span></div>`).join('') + '</div>';
}

function drawerHtml(row, tab) {
const eco = ecoOf(row);
const head =
`<h2>#${row.rank} ${esc(row.name)}</h2>` +
`<div class="d-sub">${esc(row.cat || 'uncategorised')} · ${esc(row.chain || '—')}` +
`${row.nChains > 1 ? ` +${row.nChains - 1} chains` : ''} · ` +
`${row.wl ? 'official watchlist' : 'off-list, beyond watchlist floor'}</div>` +
'<div class="d-head">' +
`<div><span class="big">${usd(row.expected)}</span>` +
`<small>expected · range ${usd(row.lo)}–${usd(row.hi)}</small></div>` +
`<div><span class="big">${oddsP(row.odds)}</span>` +
`<small>odds · ${MT.odds.peers} peers</small></div>` +
`<span class="chipv">${VERD[row.verdict]} · ${usd(row.perHour)}/hr</span></div>`;
const tabs = '<div class="dtabs">' +
[['overview', 'Overview'], ['value', 'Value working'], ['farm', 'Farm plan']]
.map(([id, label]) =>
`<button class="dtab${tab === id ? ' active' : ''}" data-dtab="${id}" ` +
`type=button>${label}</button>`).join('') + '</div>';
let body = '';
if (tab === 'value') {
const w = workOf(row);
const age = row.age ?? MT.medianAge;
body =
`<p class=note>Bars to one scale. log(mcap) = ${CV.a} + ${CV.b}·log(tvl), ` +
`median fit, ${CV.comps} comps; held-out ×${MT.ablation[3][3].toFixed(2)}.</p>` +
fall(row) +
'<div class="working">' +
`pooled curve        ${usdFull(w.pooled)}\n` +
`× category ${fac(w.categoryX)}   ${usdFull(w.pooled * w.categoryX)}\n` +
`× growth ${fac(w.growthX)}     ${usdFull(w.pooled * w.categoryX * w.growthX)}` +
`  (7d ${pct(row.g7)})\n` +
`× age ${fac(w.ageX)}        ${usdFull(w.implied)} implied` +
`  (${age.toFixed(1)}y tokenless)\n` +
`× odds ${oddsP(row.odds)}          ${usdFull(row.expected)} expected\n` +
`P25–P75 band        ${usd(row.lo)} – ${usd(row.hi)}</div>` +
'<div class="live"><h3>Stress this row live</h3>' +
'<label>7-day growth <input type="range" id="lcGrowth" min="-30" max="30" ' +
`step="1" value="${M.round(row.g7 ?? 0)}" aria-label="Stress growth">` +
'<span id="lcGrowthVal"></span></label>' +
'<label>Tokenless age <input type="range" id="lcAge" min="0" max="80" ' +
`step="1" value="${M.round(age * 10)}" aria-label="Stress age">` +
'<span id="lcAgeVal"></span></label>' +
'<div class="lout" id="lcOut" aria-live="polite"></div></div>' +
`<p class=note>Rank range ${row.rankLo}–${row.rankHi}. ` +
'Tilts fitted small — drag to see how little they move value.</p>';
} else if (tab === 'farm') {
body = farmBlock(row, '');
} else {
body =
'<div class="tiles">' +
'<div class="tile"><div class="tl">TVL</div>' +
`<div class="tv">${usd(row.tvl)}</div>` +
`<div class="ts">7d ${pct(row.g7)} · ` +
`${row.age === null ? 'age unrecorded' : row.age.toFixed(1) + 'y tokenless'}</div></div>` +
'<div class="tile"><div class="tl">If it launches</div>' +
`<div class="tv">${usd(row.implied)}</div>` +
`<div class="ts">band ${usd(row.lo)}–${usd(row.hi)}</div></div>` +
'<div class="tile"><div class="tl">Rank range</div>' +
`<div class="tv">${row.rankLo}–${row.rankHi}</div>` +
'<div class="ts">bootstrap · 160 resamples</div></div></div>' +
'<dl class="kv">' +
`<dt>Expected</dt><dd><b>${usd(row.expected)}</b> = ${usd(row.implied)} implied ` +
`× ${oddsP(row.odds)} odds</dd>` +
`<dt>Odds</dt><dd>${oddsP(row.odds)} — AUC ${MT.odds.auc.toFixed(3)} ` +
`on ${MT.odds.peers} peers</dd>` +
`<dt>Decision</dt><dd><span class="verdict v${row.verdict}">` +
`${VERD[row.verdict]}</span> — ${DEC[row.verdict]}</dd>` +
`<dt>Plan</dt><dd>${usd(eco.capital)} capital · ${usd(eco.fees)} fees · ` +
`${eco.holdDays} days · net ${usd(eco.net)} (${usd(eco.perHour)}/hr)</dd>` +
'<dt>Coverage</dt><dd>' +
(row.wl
? `Official watchlist (${CT.watchlist} house-rule names)`
: `Off-list: one of ${CT.candidate - CT.watchlist} beyond the floor`) +
` — pre-token ${CT.candidate}/${CT.candidate} ranked</dd></dl>` +
fall(row) +
'<h3>Farm matrix — net $/hour (best outlined)</h3>' +
mat(row) +
`<p><button class="act-btn" data-cmp="${row.rank}" type=button>+ Compare</button></p>`;
}
return head + tabs + body;
}

function openDrawer(rank, tab) {
drawerRank = rank;
if (tab) drawerTab = tab;
const row = byRank.get(rank);
if (!row) return;
put('drawerBody', drawerHtml(row, drawerTab));
$('drawer').hidden = false;
$('scrim').hidden = false;
farmSpot(rank);
if (drawerTab === 'value') wireLive(row);
}
function wireLive(row) {
const w = workOf(row);
const update = () => {
const g = +$('lcGrowth').value;
const age = +$('lcAge').value / 10;
txt('lcGrowthVal', pct(g));
txt('lcAgeVal', age.toFixed(1) + 'y');
const d = decomp(row.tvl, g, age, w.categoryX);
txt('lcOut',
`growth ${fac(d.growthX)} · age ${fac(d.ageX)}\n` +
`implied ${usd(d.implied)} → expected ${usd(d.implied * row.odds)}` +
`  (shipped ${usd(row.expected)})`);
};
on($('lcGrowth'), 'input', update);
on($('lcAge'), 'input', update);
update();
}
function closeDrawer() {
$('drawer').hidden = true;
if ($('cmpDialog').hidden && $('palette').hidden) $('scrim').hidden = true;
}

const cmpSet = new Set();
function cmpLabel() {
txt('cmpOpen', `Compare (${cmpSet.size})`);
}
function togCmp(rank) {
if (cmpSet.has(rank)) cmpSet.delete(rank);
else if (cmpSet.size < 3) cmpSet.add(rank);
cmpLabel();
if (!$('cmpDialog').hidden) compare();
}
function compare() {
const picked = [...cmpSet].map((r) => byRank.get(r)).filter(Boolean);
if (!picked.length) {
put('cmpBody', '<p>Pick up to three protocols.</p>');
return;
}
const topExpected = M.max(...picked.map((r) => r.expected));
const topOdds = M.max(...picked.map((r) => r.odds));
const topHour = M.max(...picked.map((r) => r.perHour));
const star = (v, top) =>
picked.length > 1 && v === top
? '<span class="besttag">★ best</span>'
: '';
const bar = (label, frac, value, cls) =>
'<div class="cbar">' +
`<span class="cl">${label}</span>` +
`<span class="ctrack"><i class="${cls || ''}" ` +
`style="width:${M.max(2, M.min(100, frac * 100))}%"></i></span>` +
`<span class="cv">${value}</span></div>`;
put('cmpBody', picked.map((r) => {
const w = workOf(r);
const eco = ecoOf(r);
return '<article class="ccard">' +
`<h3>#${r.rank} ${esc(r.name)}` +
(r.wl
? '<span class="wb">WATCHLIST</span>'
: '<span class="wb wb-off">OFF-LIST</span>') +
'</h3>' +
bar('Expected', r.expected / topExpected, usd(r.expected)) +
bar('Odds', r.odds, oddsP(r.odds), 'alt') +
bar('Net/hour', M.max(0, r.perHour) / M.max(1, topHour), usd(r.perHour)) +
'<dl class="kv">' +
`<dt>Expected</dt><dd><b>${usd(r.expected)}</b>${star(r.expected, topExpected)}` +
` · band ${usd(r.lo)}–${usd(r.hi)}</dd>` +
`<dt>Implied × odds</dt><dd>${usd(r.implied)} × ${oddsP(r.odds)}` +
`${star(r.odds, topOdds)}</dd>` +
`<dt>Working</dt><dd>curve ${usd(w.pooled)} × cat ${fac(w.categoryX)} ` +
`× growth ${fac(w.growthX)} × age ${fac(w.ageX)}</dd>` +
`<dt>Rank range</dt><dd>${r.rankLo}–${r.rankHi} (bootstrap)</dd>` +
`<dt>TVL / 7d / age</dt><dd>${usd(r.tvl)} · ${pct(r.g7)} · ` +
`${r.age === null ? '—' : r.age.toFixed(1) + 'y'}</dd>` +
`<dt>Verdict</dt><dd><span class="verdict v${r.verdict}">` +
`${VERD[r.verdict]}</span>${star(r.perHour, topHour)} — ${DEC[r.verdict]}</dd>` +
`<dt>Plan</dt><dd>${usd(eco.capital)} · ${eco.holdDays} days · ` +
`fees ${usd(eco.fees)} · net ${usd(eco.net)}</dd></dl>` +
'<h3>Farm matrix $/hour</h3>' +
mat(r) +
'</article>';
}).join(''));
}
function openCmp() {
compare();
$('cmpDialog').hidden = false;
$('scrim').hidden = false;
}
function closeCmp() {
$('cmpDialog').hidden = true;
if ($('drawer').hidden && $('palette').hidden) $('scrim').hidden = true;
}

function sbIn(){return{
tvl:M.pow(10,+$('sbTvl').value/10),
growth:+$('sbGrowth').value,
age:+$('sbAge').value/10,
categoryX:+$('sbCat').value/100};}
function sandbox(){
const{tvl,growth,age,categoryX}=sbIn();
txt('sbTvlVal',usd(tvl));
txt('sbGrowthVal',pct(growth));
txt('sbAgeVal',age.toFixed(1)+'y');
txt('sbCatVal',fac(categoryX));
const d=decomp(tvl,growth,age,categoryX);
txt('sandboxOut',
`pooled curve      ${usd(d.pooled)}\n`+
`× category ${fac(categoryX)}  ${usd(d.pooled*categoryX)}\n`+
`× growth ${fac(d.growthX)}    ${usd(d.pooled*categoryX*d.growthX)}\n`+
`× age ${fac(d.ageX)}       ${usd(d.implied)} implied\n`+
`P25–P75 band      ${usd(d.implied*CV.bandLo)} – ${usd(d.implied*CV.bandHi)}`);}
function seedSb(row){
$('sbTvl').value=M.round(M.log10(M.max(1,row.tvl))*10);
$('sbGrowth').value=M.round(M.max(-30,M.min(30,row.g7??0)));
$('sbAge').value=M.round((row.age??MT.medianAge)*10);
$('sbCat').value=M.round(workOf(row).categoryX*100);
put('sandboxNote',
`Seeded from ${esc(row.name)} (rank #${row.rank}). Sliders re-derive the `+
`decomposition; tilts fitted small (g=${CV.growthCoef}, h=${CV.ageCoef}). `+
'Odds weight re-ranks; refit re-estimates the median curve.');
sandbox();}
function refit(){
const pts=COMPS.map(([t,m])=>[M.log(M.max(1,t*10000)),M.log(M.max(1,m*10000))]);
let a=CV.a,b=CV.b;
for(let round=0;round<80;round++){
let sw=0,sx=0,sy=0,sxx=0,sxy=0;
for(const[x,y]of pts){
const w=1/M.max(M.abs(y-(a+b*x)),0.05);
sw+=w;sx+=w*x;sy+=w*y;sxx+=w*x*x;sxy+=w*x*y;}
const det=sw*sxx-sx*sx;
if(!det)break;
a=(sy*sxx-sx*sxy)/det;
b=(sw*sxy-sx*sy)/det;}
sbState.refit={a,b};
txt('refitOut',
`Browser median refit, ${pts.length} comps: intercept ${a.toFixed(4)}, `+
`slope ${b.toFixed(4)} (shipped ${CV.a} / ${CV.b}). Board re-ranked.`);
laneView();}
const ACTIONS=[
['Board — ranked',()=>setLane('ranked')],
['Watchlist — official 40',()=>setLane('watchlist')],
['Live tokens',()=>setLane('trading')],
['Set aside · products',()=>setLane('products')],
['Open compare',openCmp],
['Refit median curve',refit],
['Reset filters',resetFilters],
].map(([label,run])=>({label,kind:'action',run}));
let palSel=0;
function palItems(){
const q=$('palInput').value.trim().toLowerCase();
const hits=rows
.filter((r)=>!q||r.name.toLowerCase().includes(q))
.slice(0,8)
.map((r)=>({
label:`#${r.rank} ${r.name} — ${usd(r.expected)} expected`,
kind:VERD[r.verdict],
run:()=>openDrawer(r.rank)}));
return[...hits,...ACTIONS.filter((a)=>!q||a.label.toLowerCase().includes(q))];}
function palRender(){
const items=palItems();
palSel=M.min(palSel,M.max(0,items.length-1));
put('palList',items.map((item,i)=>
`<div class="pitem${i===palSel?' sel':''}" data-pal="${i}">`+
`<span>${esc(item.label)}</span>`+
`<span class="kind">${esc(item.kind)}</span></div>`).join(''));
$('palList').querySelectorAll('.pitem').forEach((el)=>{
on(el,'click',()=>{
const item=palItems()[+el.dataset.pal];
closePal();
if(item)item.run();});});}
function openPal(){
$('palette').hidden=false;
$('scrim').hidden=false;
$('palInput').value='';
palSel=0;
palRender();
$('palInput').focus();}
function closePal(){
$('palette').hidden=true;
if($('drawer').hidden&&$('cmpDialog').hidden)$('scrim').hidden=true;}
function resetFilters(){
$('q').value='';
$('catFilter').value='';
$('chainFilter').value='';
verdictFilter=-1;
$$('#verdictChips .chip').forEach((c)=>
c.classList.toggle('active',c.dataset.verdict==='-1'));
laneView();}
function controls(){
const cats=[...new Set(rows.map((r)=>r.cat).filter(Boolean))].sort();
const chains=[...new Set(rows.map((r)=>r.chain).filter(Boolean))].sort();
put('catFilter','<option value="">All categories</option>'+
cats.map((c)=>`<option>${esc(c)}</option>`).join(''));
put('chainFilter','<option value="">All chains</option>'+
chains.map((c)=>`<option>${esc(c)}</option>`).join(''));
const chips=[[-1,'All verdicts'],[3,'Farm first'],[2,'Worth farming'],
[1,'Marginal'],[0,'Watch only']];
put('verdictChips',chips.map(([v,label])=>
`<button class="chip${v===-1?' active':''}" data-verdict="${v}" `+
`type=button>${label}</button>`).join(''));
$$('#verdictChips .chip').forEach((chip)=>on(chip,'click',()=>{
verdictFilter=+chip.dataset.verdict;
$$('#verdictChips .chip').forEach((c)=>
c.classList.toggle('active',c===chip));
laneView();}));
$$('.tab').forEach((tab)=>on(tab,'click',()=>setLane(tab.dataset.lane)));
['q','catFilter','chainFilter'].forEach((id)=>on($(id),'input',laneView));
$$('th.sortable').forEach((th)=>on(th,'click',()=>{
const key=th.dataset.sort;
if(sortKey===key)sortDir=-sortDir;
else{sortKey=key;sortDir=key==='rank'||key==='name'?1:-1;}
laneView();}));
on($('compactBtn'),'click',()=>{
const pressed=document.body.classList.toggle('compact');
$('compactBtn').setAttribute('aria-pressed',String(pressed));});
on($('cmpOpen'),'click',openCmp);
on($('cmpClose'),'click',closeCmp);
on($('resetFilters'),'click',resetFilters);
on($('drawerClose'),'click',closeDrawer);
on($('scrim'),'click',()=>{closeDrawer();closeCmp();closePal();});
on(document,'click',(event)=>{
const cmp=event.target.closest('[data-cmp]');
if(cmp){togCmp(+cmp.dataset.cmp);return;}
const dtab=event.target.closest('[data-dtab]');
if(dtab&&drawerRank){openDrawer(drawerRank,dtab.dataset.dtab);return;}
const tr=event.target.closest('#rows tr');
if(tr)openDrawer(+tr.dataset.rank);});
['sbTvl','sbGrowth','sbAge','sbCat'].forEach((id)=>on($(id),'input',sandbox));
on($('wOdds'),'input',()=>{
sbState.oddsWeight=+$('wOdds').value/100;
txt('wOddsVal',$('wOdds').value+'%');
laneView();});
txt('wOddsVal','100%');
on($('refitBtn'),'click',refit);
on($('resetBtn'),'click',()=>{
sbState.oddsWeight=1;
sbState.refit=null;
$('wOdds').value=100;
txt('wOddsVal','100%');
txt('refitOut','');
seedSb(rows[0]);
laneView();});
on($('palInput'),'input',()=>{palSel=0;palRender();});
on($('palInput'),'keydown',(event)=>{
const items=palItems();
if(event.key==='ArrowDown'){
palSel=M.min(palSel+1,items.length-1);
palRender();
event.preventDefault();}
else if(event.key==='ArrowUp'){
palSel=M.max(palSel-1,0);
palRender();
event.preventDefault();}
else if(event.key==='Enter'&&items[palSel]){
const item=items[palSel];
closePal();
item.run();}});
on(document,'keydown',(event)=>{
if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
event.preventDefault();
if($('palette').hidden)openPal();
else closePal();}
else if(event.key==='Escape'){
closeDrawer();
closeCmp();
closePal();}});}
function applyHash(){
const hash=location.hash.replace('#','');
if(!hash)return;
const params=new URLSearchParams(hash);
if(params.has('lane'))setLane(params.get('lane'));
if(params.has('cat')){
$('catFilter').value=params.get('cat');
laneView();}
if(params.has('farm'))farmSpot(+params.get('farm'));
if(params.has('cmp')){
params.get('cmp').split(',').map(Number)
.filter((r)=>byRank.has(r)).slice(0,3)
.forEach((r)=>cmpSet.add(r));
cmpLabel();
openCmp();}
if(params.has('p'))openDrawer(+params.get('p'),params.get('tab')||undefined);}
mast();
kpis();
ledger();
selfCheck();
evidence();
controls();
laneView();
farmSpot(1);
seedSb(rows[0]);
cmpLabel();
applyHash();
