/* NLGS Handicap Tracker v3.1
   Automatic import of completed NLGS competition rounds AND completed Friendly Games.
   England Golf Handicap Index is the official handicap source (members.handicap).
   Round differentials and historical ability metrics are retained for information only.
   The tracker must not publish its calculated estimate over the official handicap.
*/
(function(){
  'use strict';

  const KEY='nlgsHandicapTrackerV3';
  const OLD_KEY_V2='nlgsHandicapTrackerV2';
  const OLD_KEY_V1='nlgsHandicapTrackerV1';

  function getMember(){
    try{return JSON.parse(sessionStorage.getItem('nlgsMember')||'null');}
    catch(e){return null;}
  }

  function memberKey(){
    const m=getMember();
    return String((m&&m.id)||((m&&m.full_name)||'').trim()||'unknown').trim();
  }

  function getAll(){
    try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}
    catch(e){return {};}
  }

  function saveAll(d){localStorage.setItem(KEY,JSON.stringify(d));}


  // Roger Margetson's verified handicap history, corrected through 16 October 2026.
  // The one-time replacement affects this player's local handicap history only;
  // original competition and Friendly Game records in the database are untouched.
  const ROGER_ID='39e93d56-4904-4287-85d0-06a9b0568898';
  const ROGER_HISTORY_CUTOFF='2026-10-16';
  const ROGER_HISTORY_KEY='nlgsRogerVerifiedHistory20261018';
  const ROGER_VERIFIED_ROUNDS=[
    ['2026-07-16','Bawburgh',11.2],
    ['2026-07-23','Royal Cromer',26.5],
    ['2026-07-26','Rookery Park',14.4],
    ['2026-07-26','Rookery Park',21.6],
    ['2026-07-29','Bawburgh',22.1],
    ['2026-08-06','Swaffham',27.7],
    ['2026-08-20','Bawburgh',13.0],
    ['2026-08-25','Royal Cromer',22.1],
    ['2026-09-02','Royal Cromer',17.6],
    ['2026-09-03','Bawburgh',18.4],
    ['2026-09-08','Royal Cromer',19.4],
    ['2026-09-09','Bawburgh',14.8],
    ['2026-09-14','Barnham Broom',22.4],
    ['2026-09-16','Bawburgh',19.3],
    ['2026-09-18','Woodhall Spa',20.1],
    ['2026-09-24','Royal Cromer',23.0],
    ['2026-10-09','Royal Cromer',22.1],
    ['2026-10-14','Bawburgh',13.9],
    ['2026-10-15','Royal Cromer',17.6],
    ['2026-10-16','Royal Norwich',19.1]
  ];

  // Gary Gudgeon's verified latest 20 England Golf rounds, checked against
  // the screenshots supplied on 2 December 2026. All four 26 July entries
  // are retained separately exactly as England Golf displays them.
  // Only Gary's local handicap tracker history is replaced; source competition,
  // Season League and Friendly Game records in the database are not modified.
  const GARY_GUDGEON_ID='e419e8f5-d122-4030-88dd-53b0de6edd40';
  const GARY_HISTORY_CUTOFF='2026-12-01';
  const GARY_HISTORY_KEY='nlgsGaryGudgeonVerifiedLatest20AutoSync20261202_v46';
  const GARY_VERIFIED_ROUNDS=[
    ['2026-07-26','Rookery Park',20.7],
    ['2026-07-26','Rookery Park',10.9],
    ['2026-07-26','Rookery Park',20.7],
    ['2026-07-26','Rookery Park',10.9],
    ['2026-08-04','Royal Cromer',17.8],
    ['2026-08-06','Swaffham',18.2],
    ['2026-08-12','Royal Cromer',13.5],
    ['2026-08-25','Royal Cromer',11.8],
    ['2026-09-02','Royal Cromer',19.4],
    ['2026-09-03','Royal Cromer',11.4],
    ['2026-09-08','Royal Cromer',14.9],
    ['2026-09-14','Barnham Broom Golf & Country Club-Hill',10.3],
    ['2026-09-18','Woodhall Spa',17.1],
    ['2026-09-24','Royal Cromer',12.3],
    ['2026-09-27','Royal Cromer',23.0],
    ['2026-10-15','Royal Cromer',15.8],
    ['2026-10-16','Royal Norwich-Main',21.8],
    ['2026-10-27','Felixstowe Ferry-Martello Course',16.3],
    ['2026-11-04','Royal Cromer',20.3],
    ['2026-12-01','Royal Cromer',20.3]
  ];

  function isGaryGudgeon(){
    const m=getMember();
    if(!m)return false;
    const id=String(m.id||m.member_id||'').trim();
    const name=String(m.full_name||m.name||m.display_name||'').trim().toLowerCase();
    return id===GARY_GUDGEON_ID || name==='gary gudgeon';
  }

  function updateGarySyncCard(){
    if(!isGaryGudgeon())return;
    const syncCard=document.getElementById('nlgsHcpSyncCard');
    if(!syncCard)return;
    syncCard.innerHTML=
      '<div class="label">ROUND SYNC</div>'+
      '<div class="small" style="line-height:1.55;margin-top:8px">'+
      'Your 20 verified England Golf rounds are the master handicap record through 1 December 2026. '+
      'New completed eligible rounds dated after 1 December 2026 are imported automatically. '+
      'Your Season League results, points and standings remain unchanged.'+
      '</div>';
  }

  function verifiedGaryRounds(){
    return GARY_VERIFIED_ROUNDS.map(([date,course,diff])=>({
      diff,
      source:'manual',
      competitionName:course,
      date:date+'T12:00:00',
      verifiedGaryGudgeonHistory:true
    }));
  }

  function applyGaryHistoryReplacement(){
    if(!isGaryGudgeon())return;
    try{
      // One-time clean reset: discard all previous local/imported tracker rows
      // and seed the tracker with only Gary's 20 verified master rounds.
      // Future eligible rounds after the cutoff are imported automatically.
      if(localStorage.getItem(GARY_HISTORY_KEY)==='done')return;
      const d=getAll(), k=memberKey();
      d[k]=verifiedGaryRounds();
      saveAll(d);
      localStorage.setItem(GARY_HISTORY_KEY,'done');
    }catch(e){
      console.warn('Gary Gudgeon verified history reset skipped:',e);
    }
  }

  function enforceGaryHistoryCutoff(rounds){
    if(!isGaryGudgeon())return rounds;
    const later=rounds.filter(r=>String(r&&r.date||'').slice(0,10)>GARY_HISTORY_CUTOFF);
    return verifiedGaryRounds().concat(later)
      .sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  }

  // Shared exclusion used by local history and every database import path.
  // It prevents test medals/competitions/games being counted as handicap rounds.
  const NLGS_TEST_COMPETITION_IDS=new Set([
    'd7b3eb3e-6d0c-4715-999d-4aca51fc61b4',
    '2edcb886-1fda-4b40-a3cc-efcec090d95b'
  ]);

  function isTestHandicapRound(round){
    if(!round)return true;
    const ids=[round.individualCompetitionId,round.competitionId,
      round.knockoutCompetitionId].map(v=>String(v||''));
    if(ids.some(id=>NLGS_TEST_COMPETITION_IDS.has(id)))return true;
    const text=[round.competitionName,round.friendlyName,round.friendlyFormat,
      round.resultSummary,round.courseName,round.course].map(v=>String(v||'').toLowerCase()).join(' ');
    return /\btest\b|\btesting\b|stapleford\s+test/.test(text);
  }

  function isRoger(){
    const m=getMember();
    return String(m&&(m.id||m.member_id)||'')===ROGER_ID;
  }

  function verifiedRogerRounds(){
    return ROGER_VERIFIED_ROUNDS.map(([date,course,diff])=>({
      diff,
      source:'manual',
      competitionName:course,
      date:date+'T12:00:00',
      verifiedRogerHistory:true
    }));
  }

  function applyRogerHistoryReplacement(){
    if(!isRoger())return;
    try{
      if(localStorage.getItem(ROGER_HISTORY_KEY)==='done')return;
      const d=getAll(), k=memberKey();
      const current=Array.isArray(d[k])?d[k]:[];
      // Keep only rounds after the verified history cutoff; replace all earlier
      // local entries with the user's confirmed 20-round master list.
      const later=current.filter(r=>{
        const date=String(r&&r.date||'').slice(0,10);
        return date>ROGER_HISTORY_CUTOFF;
      });
      d[k]=verifiedRogerRounds().concat(later)
        .sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
      saveAll(d);
      localStorage.setItem(ROGER_HISTORY_KEY,'done');
    }catch(e){
      console.warn('Roger verified handicap history replacement skipped:',e);
    }
  }

  function enforceRogerHistoryCutoff(rounds){
    if(!isRoger())return rounds;
    // Do not let a subsequent sync re-add historical duplicates dated on or
    // before the verified cutoff. Keep all later rounds and the verified list.
    const later=rounds.filter(r=>String(r&&r.date||'').slice(0,10)>ROGER_HISTORY_CUTOFF);
    return verifiedRogerRounds().concat(later)
      .sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  }


  function getRounds(){
    const d=getAll(), k=memberKey();
    const r=Array.isArray(d[k])?d[k]:[];
    const cleaned=r.map(x=>{
      if(typeof x==='number') return {diff:x,source:'manual'};
      return x;
    }).filter(x=>x&&Number.isFinite(Number(x.diff))&&!isTestHandicapRound(x))
      .map(x=>({...x,diff:Number(x.diff)}));
    // Gary's tracker uses the verified 20-round master history. Ignore older
    // imported/manual/test records; only genuinely new rounds after 1 Dec 2026
    // can be added to that verified base.
    return enforceGaryHistoryCutoff(cleaned);
  }

  function saveRounds(r){
  const m=getMember();

  if(String(m&& (m.id||m.member_id) || '')==='39e93d56-4904-4287-85d0-06a9b0568898'){
    r=r.filter(x=>{
      const name=String(x&&x.competitionName||'').toLowerCase();
      const date=String(x&&x.date||'').slice(0,10);

      return !(name.includes('barnham') &&
               date==='2026-09-14' &&
               Number(x.diff)===23.3);
    });
  }
if(String(m && (m.id||m.member_id) || '')==='776a7e18-c032-42b0-a9ca-57a56a8531c6'){
  r=r.filter(x=>{
    const name=String(x&&x.competitionName||'').toLowerCase();
    const date=String(x&&x.date||'').slice(0,10);
    return !(name.includes('barnham') &&
             date==='2026-09-14' &&
             Number(x.diff)===15.9);
  });
}
  // Apply the same test-round exclusion before persisting local history.
  r=r.filter(x=>!isTestHandicapRound(x));
  // Keep Gary's verified master list as the sole base record. Old entries dated
  // on or before 1 Dec 2026 are excluded; database records remain untouched.
  r=enforceGaryHistoryCutoff(r);
  const d=getAll();
  d[memberKey()]=r;
  saveAll(d);
}

  // Correct only Lee Turner's confirmed erroneous imported rounds. His manual
  // entries are deliberately retained, including the 21.2 Gorleston round and
  // the manual Swaffham 27.7 round.
  const LEE_TURNER_ID='88f0e6e6-6a0d-427f-9eee-d330e20bdcbe';

  function cleanLeeTurnerRounds(){
    const m=getMember();
    if(String(m&&(m.id||m.member_id)||'')!==LEE_TURNER_ID)return;
    const rounds=getRounds();
    const cleaned=rounds.filter(r=>{
      if(r.source!=='competition')return true;
      const name=String(r.competitionName||'').toLowerCase();
      const date=String(r.date||'').slice(0,10);
      const diff=Math.round(Number(r.diff)*10)/10;
      if(name.includes('rookery park')||name.includes('heacham manor'))return false;
      if(name.includes('gorleston')&&diff===20.2)return false;
      if(name.includes('swaffham')&&date==='2026-08-06'&&diff===27.7)return false;
      return true;
    });
    if(cleaned.length!==rounds.length){
      cleaned.sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
      saveRounds(cleaned);
    }
  }

  function fmt(n){return Number.isFinite(n)?n.toFixed(1):'—';}

  function addStyles(){
    if(document.getElementById('nlgsHandicapTrackerStylesV3'))return;
    const s=document.createElement('style');
    s.id='nlgsHandicapTrackerStylesV3';
    s.textContent='.nlgs-hcp-stat{background:#f8faf7;border-radius:12px;padding:12px}.nlgs-hcp-stat b{display:block;font-size:21px;color:var(--green);margin-top:4px}';
    document.head.appendChild(s);
  }

  function buildSection(){
    if(document.getElementById('handicapTracker'))return;

    const section=document.createElement('section');
    section.id='handicapTracker';
    section.className='screen';

    section.innerHTML=`
      <div class="hero">
        <div class="sub">NLGS HANDICAP</div>
        <h1>Handicap Tracker</h1>
        <p>World Handicap System score record</p>
      </div>

      <div class="card">
        <div class="label">PLAYER</div>
        <div class="big" id="nlgsHcpPlayer" style="margin-top:5px">—</div>
        <div class="small">This tracker is tied automatically to the logged-in NLGS member.</div>
      </div>

      <div class="card">
        <div class="label">WHS HANDICAP CALCULATION</div>
        <div class="grid2" style="margin-top:10px">
          <div class="nlgs-hcp-stat"><span class="small">WHS Index (provisional)</span><b id="nlgsHcpForm">—</b></div>
          <div class="nlgs-hcp-stat"><span class="small">Scores in scoring record</span><b id="nlgsHcpAbility">—</b></div>
          <div class="nlgs-hcp-stat"><span class="small">WHS calculation</span><b id="nlgsHcpLimit" style="font-size:14px">—</b></div>
          <div class="nlgs-hcp-stat"><span class="small">Official England Golf Index</span><b id="nlgsHcpValue">—</b></div>
        </div>
        <div class="small" id="nlgsWHSStatus" style="line-height:1.55;margin-top:10px"></div>
        <div style="margin-top:12px">
          <div class="label">COUNTING DIFFERENTIALS</div>
          <div class="small" id="nlgsWHSCountedScores" style="line-height:1.6;margin-top:6px">—</div>
        </div>
      </div>

      <div class="card" id="nlgsHcpSyncCard">
        <div class="label">NLGS ROUND SYNC</div>
        <div class="small" style="line-height:1.5;margin-top:8px">
          Completed NLGS competition rounds and completed Friendly Games are imported automatically and used as score differentials in the WHS scoring record.
        </div>
        <button class="btn" style="margin-top:10px" onclick="nlgsHcpSyncRounds()">SYNC COMPLETED ROUNDS</button>
        <div id="nlgsHcpSyncMsg" class="small" style="margin-top:8px"></div>
      </div>

      <div class="card">
        <div class="label">ADD SCORE DIFFERENTIAL</div>
        <div style="margin-top:8px">
  <label class="label" style="display:block;margin-bottom:6px">DATE</label>
  <input id="nlgsHcpDate" class="input" type="date">
</div>

<div style="margin-top:10px">
  <label class="label" style="display:block;margin-bottom:6px">SCORE DIFFERENTIAL</label>
  <input id="nlgsHcpDiff" class="input" type="number" step="0.1" inputmode="decimal" placeholder="e.g. 12.4">
</div>
        <button class="btn" style="margin-top:10px" onclick="nlgsHcpAddRound()">ADD ROUND</button>
        <div id="nlgsHcpMsg" class="small" style="margin-top:8px"></div>
      </div>

      <div class="card">
        <div class="row">
          <div class="label">ROUND HISTORY</div>
          <button class="btn secondary" style="width:auto;padding:8px 10px" onclick="nlgsHcpClearRounds()">CLEAR</button>
        </div>
        <div id="nlgsHcpHistory" style="max-height:360px;overflow:auto;margin-top:8px">No rounds recorded.</div>
      </div>

      <div class="card">
        <div class="label">ROUND HISTORY INFORMATION</div>
        <div class="small" style="line-height:1.65;margin-top:8px">
          • The provisional WHS Index uses the WHS scores-counting table: the best 1 to 8 differentials, depending on the number of scores in the record.<br>
          • Fewer than 3 scores are not enough to calculate a WHS Index.<br>
          • The official England Golf Handicap Index remains separate and is read from your NLGS member record. This tracker never overwrites it.<br>
          • WHS exceptional-score reductions and the 365-day Low Handicap Index soft/hard caps need verified historical Handicap Index snapshots. Where those snapshots are missing, this display is explicitly provisional and does not invent them.<br>
          • Course Handicap and Playing Handicap are calculated separately for the course, tees and competition allowance.
        </div>
      </div>

      <button class="btn secondary" onclick="show('mygolf')">BACK TO MY GOLF</button>`;

    const builder=document.getElementById('competitionBuilder');
    const main=document.querySelector('main');
    if(builder)builder.parentNode.insertBefore(section,builder);
    else if(main)main.appendChild(section);
  }

  function addHomeTile(){
    // Home tiles are rebuilt by the main app during login/navigation.
    // Reinsert the tracker tile whenever Home is rendered.
    if(document.getElementById('nlgsHandicapHomeTile'))return;
    const tiles=Array.from(document.querySelectorAll('.tile'));
    const myGolfTile=tiles.find(t=>{
      const action=String(t.getAttribute('onclick')||'').replace(/\\s/g,'');
      return action.includes("show('mygolf')");
    });
    if(!myGolfTile||!myGolfTile.parentNode)return;
    const tile=document.createElement('button');
    tile.id='nlgsHandicapHomeTile';
    tile.className='tile';
    tile.setAttribute('onclick',"show('handicapTracker')");
    tile.innerHTML='📊<b>Handicap Tracker</b><span>England Golf Handicap Index: <strong id="nlgsHcpHomeValue">—</strong></span>';
    myGolfTile.parentNode.insertBefore(tile,myGolfTile.nextSibling);
  }

  function addMyGolfButton(){
    if(document.getElementById('nlgsHandicapMyGolfButton'))return;
    const g=document.getElementById('mygolf');
    if(!g)return;
    const b=document.createElement('button');
    b.id='nlgsHandicapMyGolfButton';
    b.className='btn';
    b.textContent='OPEN HANDICAP TRACKER';
    b.onclick=()=>show('handicapTracker');
    g.appendChild(b);
  }

  // WHS score-counting table (Rules of Handicapping, 2024 onward).
  // This calculates the score-differential component of the Index. Historical
  // Low Handicap Index and exceptional-score adjustments are only applied
  // when the required verified historical Index data is present; the current
  // member Handicap Index is never substituted for missing historical data.
  function whsScoresToCount(count){
    if(count<3)return 0;
    if(count===3)return 1;
    if(count===4)return 1;
    if(count===5)return 1;
    if(count===6)return 2;
    if(count<=8)return 2;
    if(count<=11)return 3;
    if(count<=14)return 4;
    if(count<=16)return 5;
    if(count<=18)return 6;
    if(count===19)return 7;
    return 8;
  }

  function calculate(){
    const r=getRounds().slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
    const last20=r.slice(-20);
    const count=last20.length;
    const take=whsScoresToCount(count);
    const selected=last20.slice().sort((a,b)=>a.diff-b.diff).slice(0,take);
    const values=selected.map(x=>Number(x.diff)).filter(Number.isFinite);
    const rawIndex=values.length===take && take>0
      ?values.reduce((a,b)=>a+b,0)/take
      :NaN;
    const whsIndex=Number.isFinite(rawIndex)?Math.round(rawIndex*10)/10:NaN;
    const adjustment=take?('Best '+take+' of '+count):'Need 3 scores';
    const missingHistory=last20.some(x=>!Number.isFinite(Number(x.handicapIndexAtTime)));
    return {
      r,
      form:whsIndex,
      ability:count,
      limit:adjustment,
      handicap:whsIndex,
      whsIndex,
      count,
      take,
      selected,
      missingHistory
    };
  }

  let lastPublishedHandicap='';
  async function publishCalculatedHandicap(member, handicap){
    const creds=window.nlgsLoginCredentials;
    if(!member || !creds || !creds.name || !creds.pin ||
       !Number.isFinite(handicap) || typeof sb==='undefined' || !sb ||
       typeof sb.rpc!=='function') return;
    const value=Math.round(handicap*10)/10;
    const key=String(member.id||member.full_name||member.name)+'|'+value;
    if(key===lastPublishedHandicap)return;
    try{
      const result=await sb.rpc('publish_nlgs_handicap',{
        p_full_name:creds.name,
        p_pin:creds.pin,
        p_nlgs_handicap:value
      });
      if(!result.error)lastPublishedHandicap=key;
      else console.warn('NLGS handicap publish skipped:',result.error);
    }catch(e){
      console.warn('NLGS handicap publish skipped:',e);
    }
  }

  function render(){
  const m=getMember(),x=calculate();

  const p=document.getElementById('nlgsHcpPlayer');
  if(p)p.textContent=(m&&(m.full_name||m.name))||'Logged-in member';

  [
    ['nlgsHcpForm',x.form],
    ['nlgsHcpAbility',x.ability],
    ['nlgsHcpLimit',x.limit],
    ['nlgsHcpValue',Number(m&&m.handicap)]
  ].forEach(a=>{
    const e=document.getElementById(a[0]);
    if(e)e.textContent=(a[0]==='nlgsHcpLimit'?String(a[1]):fmt(a[1]));
  });

  const countedScores=document.getElementById('nlgsWHSCountedScores');
  if(countedScores){
    countedScores.innerHTML=x.selected.length
      ?x.selected.slice().sort((a,b)=>a.diff-b.diff).map(v=>{
          const date=v.date?new Date(v.date).toLocaleDateString('en-GB'):'Date unavailable';
          return '<div>'+date+' — <b>'+fmt(Number(v.diff))+'</b></div>';
        }).join('')
      :'Not enough scores yet.';
  }

  const whsStatus=document.getElementById('nlgsWHSStatus');
  if(whsStatus){
    if(x.count<3){
      whsStatus.textContent='WHS Index not available yet — at least 3 score differentials are required.';
    }else{
      whsStatus.textContent='Provisional score-differential calculation. '+
        'Exceptional-score reductions and the 365-day Low Handicap Index caps are not applied unless verified historical Handicap Index snapshots are available. '+
        'The official England Golf Index shown separately remains unchanged.';
    }
  }

  // Show the official England Golf Handicap Index, not the historical estimate.
  const officialHandicap=Number(m&&m.handicap);
  const homeHcp=document.getElementById('nlgsHcpHomeValue');
  if(homeHcp)homeHcp.textContent=fmt(officialHandicap);

  // My Golf player and handicap
  const name=document.getElementById('myGolfName');
  if(name)name.textContent=(m&&(m.full_name||m.name))||'Member';

  const mh=document.getElementById('myGolfHcp');
  if(mh)mh.textContent=fmt(officialHandicap);

  // My Golf statistics
  const roundsEl=document.getElementById('myGolfRounds');
  const averageEl=document.getElementById('myGolfAverage');
  const bestEl=document.getElementById('myGolfBest');
  const lastEl=document.getElementById('myGolfLast');

  if(roundsEl)roundsEl.textContent=String(x.r.length);

  if(x.r.length){
    const diffs=x.r.map(r=>Number(r.diff)).filter(Number.isFinite);
    const average=diffs.length
      ?diffs.reduce((a,b)=>a+b,0)/diffs.length
      :NaN;
    const best=diffs.length?Math.min(...diffs):NaN;
    const last=diffs.length?diffs[diffs.length-1]:NaN;

    if(averageEl)averageEl.textContent=fmt(average);
    if(bestEl)bestEl.textContent=fmt(best);
    if(lastEl)lastEl.textContent=fmt(last);
  }else{
    if(averageEl)averageEl.textContent='—';
    if(bestEl)bestEl.textContent='—';
    if(lastEl)lastEl.textContent='—';
  }

  // Recent results
  const recent=document.getElementById('myGolfRecent');

  if(recent){
    if(!x.r.length){
      recent.textContent='No rounds recorded.';
    }else{
      recent.innerHTML=x.r.slice().reverse().slice(0,5).map((v,i)=>{
        let label=v.competitionName||'Manual entry';

        if(v.source==='competition')
          label=v.competitionName||'NLGS competition';

        if(v.source==='friendly')
          label=v.friendlyName||v.competitionName||'Friendly Game';
if(v.source==='individual')
  label=v.competitionName||'Individual Competition';
        let date='';
        if(v.date){
          const d=new Date(v.date);
          if(!isNaN(d.getTime()))
            date=d.toLocaleDateString('en-GB');
        }

        return '<div class="row" style="padding:9px 0;border-bottom:1px solid var(--line)">' +
          '<div><b>'+label+'</b><br>' +
          '<span class="small">'+date+'</span></div>' +
          '<b>'+fmt(v.diff)+'</b>' +
          '</div>';
      }).join('');
    }
  }

  const h=document.getElementById('nlgsHcpHistory');
  if(!h)return;

  h.innerHTML=x.r.length
    ?x.r.slice().reverse().map((v,i)=>{
      let label=v.competitionName||'Manual entry';

      if(v.source==='competition')
        label=v.competitionName||'NLGS competition';

      if(v.source==='friendly')
        label=v.friendlyName||v.competitionName||'Friendly Game';
if(v.source==='individual')
  label=v.competitionName||'Individual Competition';
      const actualIndex=x.r.length-1-i;

const roundDate=v.date
  ? new Date(v.date).toLocaleDateString('en-GB')
  : '';

return '<div style="padding:9px 0;border-bottom:1px solid #ddd">' +
'<div style="display:flex;justify-content:space-between">' +
'<div><b>Round '+(x.r.length-i)+'</b> — Score Differential '+fmt(v.diff)+'<br>' +
'<span class="small">'+label+'</span>' +
(roundDate ? '<br><span class="small">'+roundDate+'</span>' : '') +
'</div>' +
'<button class="btn secondary" style="width:auto;padding:8px 10px" onclick="nlgsHcpRemoveRound('+actualIndex+')">CLEAR</button>' +
'</div></div>';
      
    }).join('')
    :'No rounds recorded.';
}
   function correctKnownRoundDates(){
  const rounds=getRounds();
  let changed=false;

  // Correct only the known Season League rounds that were accidentally
  // imported with 11 October 2026 as their date. This runs separately for
  // each logged-in member, so each player's own matching entries are fixed.
  // Scores, differentials, sources, and all other dates remain untouched.
  const seasonLeagueDates=[
    {name:'rookery park',date:'2026-04-10'},
    {name:'gorleston',date:'2026-05-27'},
    {name:'heacham manor',date:'2026-07-03'},
    {name:'swaffham',date:'2026-08-06'},
    {name:'barnham',date:'2026-09-14'},
    {name:'royal norwich',date:'2026-10-16'}
  ];

  rounds.forEach(r=>{
    const comp=String(r.competitionName||'').toLowerCase();
    const friendly=String(r.friendlyName||'').toLowerCase();
    const label=comp+' '+friendly;
    const currentDate=String(r.date||'').slice(0,10);

    // Preserve the established Barnham correction for any Barnham round.
    if(label.includes('barnham') && currentDate!=='2026-09-14'){
      r.date='2026-09-14T12:00:00';
      changed=true;
      return;
    }

    // Correct the other Season League rounds only when they carry the known
    // incorrect date. Royal Norwich is left alone unless it has that date.
    if(currentDate==='2026-10-11'){
      const match=seasonLeagueDates.find(item=>label.includes(item.name));
      if(match){
        r.date=match.date+'T12:00:00';
        changed=true;
      }
    }
  });

  if(changed){
    rounds.sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
    saveRounds(rounds);
  }
}
   function migrateOld(){
  try{
    const d=getAll(),k=memberKey();
      if(Array.isArray(d[k])&&d[k].length)return;

      const old2=JSON.parse(localStorage.getItem(OLD_KEY_V2)||'{}');
      if(old2&&Array.isArray(old2[k])&&old2[k].length){
        d[k]=old2[k].map(v=>{
          if(typeof v==='number')return {diff:Number(v),source:'manual'};
          return v;
        }).filter(x=>x&&Number.isFinite(Number(x.diff)))
         .map(x=>({...x,diff:Number(x.diff)}));
        saveAll(d);
        return;
      }

      const old1=JSON.parse(localStorage.getItem(OLD_KEY_V1)||'{}');
      if(old1&&Array.isArray(old1[k])){
        d[k]=old1[k].map(v=>({diff:Number(v),source:'manual'}))
          .filter(x=>Number.isFinite(x.diff));
        saveAll(d);
      }
    }catch(e){}
  }

  function courseRoundDiff(player,scores,holes,c){
    let adjusted=0;
    let holesPlayed=0;
    let courseHcp=Number(player.handicap_index);

    if(!Number.isFinite(courseHcp))
      courseHcp=Number(player.handicap||0);

    courseHcp=Math.round(
      courseHcp*(Number(c.slope_rating||113)/113)+
      (Number(c.course_rating||c.par||0)-Number(c.par||0))
    );

    const ordered=(holes||[]).slice().sort((a,b)=>Number(a.hole_no)-Number(b.hole_no));
    const strokesByHole={};
    (scores||[]).forEach(s=>{
      strokesByHole[String(s.hole_no)]=Number(s.strokes);
    });

    const extra=Math.max(0,courseHcp);
    const base=Math.floor(extra/18);
    const rem=extra%18;

    ordered.forEach(h=>{
      const s=strokesByHole[String(h.hole_no)];
      if(Number.isFinite(s)){
        const shots=base+(Number(h.stroke_index)<=rem?1:0);
        adjusted+=Math.min(s,Number(h.par)+2+shots);
        holesPlayed++;
      }
    });

    const cr=Number(c.course_rating);
    const slope=Number(c.slope_rating);

    if(holesPlayed!==18||!Number.isFinite(cr)||!Number.isFinite(slope)||slope<=0||adjusted<=0)
      return NaN;

    return (113/slope)*(adjusted-cr);
  }


  // Handicap differential for completed knockout matches. Holes not played
  // because the match ended early are recorded as net par: par plus any
  // course-handicap strokes on that hole. Match result/scoring is untouched.
  function knockoutRoundDiff(grossScores, holes, courseHandicap, teeData){
    const ordered=(holes||[]).slice().sort((a,b)=>Number(a.hole_no)-Number(b.hole_no));
    const scores=Array.isArray(grossScores)?grossScores:[];
    const cr=Number(teeData&&teeData.course_rating);
    const slope=Number(teeData&&teeData.slope_rating);
    const hcp=Number(courseHandicap);
    if(ordered.length!==18||scores.length!==18||!Number.isFinite(hcp)||
       !Number.isFinite(cr)||!Number.isFinite(slope)||slope<=0)return NaN;
    const totalHcp=Math.max(0,Math.round(hcp));
    const base=Math.floor(totalHcp/18), rem=totalHcp%18;
    let adjusted=0, played=0, seenUnplayed=false;
    for(const h of ordered){
      const idx=Number(h.hole_no)-1;
      const raw=scores[idx];
      const missing=raw==null||raw===''||!Number.isFinite(Number(raw))||Number(raw)<1;
      const shots=base+(Number(h.stroke_index)<=rem?1:0);
      if(missing){
        seenUnplayed=true;
        adjusted+=Number(h.par)+shots;
      }else{
        // The scoring system stores unplayed holes as trailing nulls.
        if(seenUnplayed)return NaN;
        adjusted+=Math.min(Number(raw),Number(h.par)+2+shots);
        played++;
      }
    }
    if(played<1||adjusted<=0)return NaN;
    return (113/slope)*(adjusted-cr);
  }

  function parseScores(value){
    if(typeof value==='string'){
      try{return JSON.parse(value)||{};}catch(e){return {};}
    }
    return value&&typeof value==='object'?value:{};
  }

  function friendlyScoreMapForPlayer(game,playerData,playerIndex){
    const all=parseScores(game.scores);
    const name=String(playerData?.name||game.players?.[playerIndex]||'').trim();

    return all[name]||
      all[String(game.players?.[playerIndex]||'').trim()]||
      {};
  }

  function friendlyRoundDiff(playerData,scoreMap,holes,game){
    const ordered=(holes||[]).slice().sort((a,b)=>Number(a.hole_no)-Number(b.hole_no));
    if(ordered.length!==18)return NaN;

    let courseHcp=Number(playerData?.courseHandicap);
    if(!Number.isFinite(courseHcp))
      courseHcp=Number(playerData?.course_hcp);

    if(!Number.isFinite(courseHcp)){
      const hi=Number(playerData?.handicapIndex);
      const slope=Number(game.slope_rating);
      const cr=Number(game.course_rating);
      const par=Number(game.par);
      if(Number.isFinite(hi)&&Number.isFinite(slope)&&slope>0&&Number.isFinite(cr)&&Number.isFinite(par)){
        courseHcp=Math.round(hi*(slope/113)+(cr-par));
      }
    }

    if(!Number.isFinite(courseHcp))
      courseHcp=Number(playerData?.playingHandicap||0);

    if(!Number.isFinite(courseHcp))return NaN;

    const base=Math.floor(Math.max(0,courseHcp)/18);
    const rem=Math.max(0,courseHcp)%18;
    let adjusted=0;
    let holesPlayed=0;

    for(const h of ordered){
      let s=scoreMap[String(h.hole_no)];
      if(s==null)s=scoreMap[h.hole_no];
      s=Number(s);

      if(!Number.isFinite(s)||s<1)continue;

      const shots=base+(Number(h.stroke_index)<=rem?1:0);
      adjusted+=Math.min(s,Number(h.par)+2+shots);
      holesPlayed++;
    }

    const cr=Number(game.course_rating);
    const slope=Number(game.slope_rating);

    if(holesPlayed!==18||!Number.isFinite(cr)||!Number.isFinite(slope)||slope<=0||adjusted<=0)
      return NaN;

    return (113/slope)*(adjusted-cr);
  }

  function friendlyPlayerIndex(game,m){
    const meId=String(m.id||m.member_id||'');
    const myName=String(m.full_name||m.name||'').trim().toLowerCase();
    const pd=Array.isArray(game.player_data)?game.player_data:[];
    const players=Array.isArray(game.players)?game.players:[];

    let i=pd.findIndex(p=>{
      const id=String(p?.memberId||p?.member_id||p?.member_uuid||'');
      const name=String(p?.name||'').trim().toLowerCase();
      return (id&&id===meId)||(name&&name===myName);
    });

    if(i<0){
      i=players.findIndex(n=>String(n||'').trim().toLowerCase()===myName);
    }
    return i;
  }

  function jsonValue(v,fallback){
    if(v==null)return fallback;
    if(typeof v==='string'){
      try{return JSON.parse(v);}
      catch(e){return fallback;}
    }
    return v;
  }

  function normaliseFriendlyGame(g){
    if(!g)return null;
    const x={...g};
    x.players=jsonValue(x.players,[]);
    x.player_data=jsonValue(x.player_data,[]);
    x.hole_data=jsonValue(x.hole_data,[]);
    x.scores=jsonValue(x.scores,{});
    return x;
  }

  function friendlyPlayerData(game){
    const pd=jsonValue(game.player_data,[]);
    if(Array.isArray(pd))return pd;
    if(pd&&typeof pd==='object'){
      return Object.entries(pd).map(([name,value])=>({
        ...(value&&typeof value==='object'?value:{}),
        name:(value&&value.name)||name
      }));
    }
    return [];
  }

  function friendlyScoreMap(game,pd,pi){
    const all=jsonValue(game.scores,{});
    const name=String(pd?.name||game.players?.[pi]||'').trim();
    if(!all||typeof all!=='object')return {};
    return all[name]||all[String(game.players?.[pi]||'').trim()]||{};
  }

  async function getFriendlyGameRobust(summary){
    const sid=String(summary?.id||summary?.game_id||'');
    let game=normaliseFriendlyGame(summary);

    // The normal RPC is the authoritative route used by the Friendly Game app.
    if(sid){
      try{
        const detail=await sb.rpc('get_friendly_game',{p_id:sid});
        if(!detail.error&&detail.data){
          const d=Array.isArray(detail.data)?detail.data[0]:detail.data;
          if(d)game=normaliseFriendlyGame(d);
        }
      }catch(e){}
    }

    // If the list RPC only returns a summary, try the table directly as a
    // fallback. This is harmless when RLS blocks it; the RPC route above
    // remains the normal path.
    if(sid && (!Array.isArray(game.hole_data)||game.hole_data.length!==18)){
      try{
        const q=await sb.from('friendly_games').select('*').eq('id',sid).maybeSingle();
        if(!q.error&&q.data)game=normaliseFriendlyGame(q.data);
      }catch(e){}
    }

    return game;
  }


  function friendlyRoundStats(pd,scoreMap,holes,game){
    let gross=0, points=0, playingHcp=Number(pd?.playingHandicap);
    if(!Number.isFinite(playingHcp)) playingHcp=Number(pd?.playing_handicap);
    if(!Number.isFinite(playingHcp)) playingHcp=Number(pd?.courseHandicap);
    if(!Number.isFinite(playingHcp)) playingHcp=Number(pd?.course_handicap);
    if(!Number.isFinite(playingHcp)) playingHcp=0;

    const base=Math.floor(Math.max(0,playingHcp)/18);
    const rem=Math.max(0,playingHcp)%18;

    for(const h of holes){
      let v=scoreMap[String(h.hole_no)];
      if(v==null)v=scoreMap[h.hole_no];
      const sc=Number(v);
      const par=Number(h.par);
      const si=Number(h.stroke_index);
      if(!Number.isFinite(sc)||!Number.isFinite(par))continue;
      gross+=sc;
      const shots=base+(Number.isFinite(si)&&si<=rem?1:0);
      const net=sc-shots;
      points+=Math.max(0,2-(net-par));
    }

    return {
      gross,
      playingHcp,
      net:gross-playingHcp,
      stableford:points
    };
  }

  async function syncFriendlyGames(rounds,m){
    let added=0;
    let candidates=[];

    try{
      const completed=await sb.rpc('list_completed_friendly_games');
      if(!completed.error && Array.isArray(completed.data)) candidates=completed.data;
    }catch(e){}

    try{
      const result=await sb.rpc('list_friendly_games');
      if(!result.error && Array.isArray(result.data)){
        const seen=new Set(candidates.map(x=>String(x?.id||x?.game_id||'')));
        result.data.forEach(g=>{
          const id=String(g?.id||g?.game_id||'');
          if(id&&!seen.has(id)){candidates.push(g);seen.add(id);}
        });
      }
    }catch(e){}

    try{
      const today=new Date().toISOString().slice(0,10);
      const q=await sb.from('friendly_games').select('*').eq('status','complete').lte('game_date',today).order('game_date',{ascending:false});
      if(!q.error&&Array.isArray(q.data)){
        const seen=new Set(candidates.map(x=>String(x?.id||x?.game_id||'')));
        q.data.forEach(g=>{
          const id=String(g?.id||g?.game_id||'');
          if(id&&!seen.has(id)){candidates.push(g);seen.add(id);}
        });
      }
    }catch(e){}

    for(const summary of candidates){
      const gid=String(summary?.id||summary?.game_id||'');
      if(!gid)continue;

      const existing=rounds.find(r=>r.source==='friendly'&&String(r.friendlyGameId)===gid);
      const game=await getFriendlyGameRobust(summary);
      if(!game)continue;
      if(!game)continue;

      const players=Array.isArray(game.players)?game.players:[];
      const playerData=friendlyPlayerData(game);
      const meId=String(m.id||m.member_id||'');
      const myName=String(m.full_name||m.name||'').trim().toLowerCase();

      let pi=playerData.findIndex(p=>{
        const id=String(p?.memberId||p?.member_id||p?.member_uuid||'');
        const name=String(p?.name||'').trim().toLowerCase();
        return (id&&id===meId)||(name&&name===myName);
      });
      if(pi<0)pi=players.findIndex(n=>String(n||'').trim().toLowerCase()===myName);
      if(pi<0)continue;

      const pd=playerData[pi]||{name:players[pi]||m.full_name||m.name};
      let scoreMap=friendlyScoreMap(game,pd,pi);
      const holes=jsonValue(game.hole_data,[]);
      if(!Array.isArray(holes)||holes.length!==18)continue;
if(!Array.from({length:18},(_,i)=>Number(scoreMap[i+1])).every(v=>Number.isFinite(v)&&v>=1)){
  const creds=window.nlgsLoginCredentials;

  if(creds&&creds.name&&creds.pin){
    const recovered=await sb.rpc('get_friendly_submission_status',{
      p_friendly_game_id:gid,
      p_member_name:creds.name,
      p_member_pin:creds.pin
    });

    if(!recovered.error&&recovered.data){
      const submissions=recovered.data.submissions||[];
      const fixed={};

      submissions.forEach(r=>{
        if(Number(r.player_index)===pi){
          fixed[Number(r.hole_no)]=Number(r.strokes);
        }
      });

      if(Array.from({length:18},(_,i)=>fixed[i+1]).every(v=>Number.isFinite(v)&&v>=1)){
        scoreMap=fixed;
      }
    }
  }
}
      let validScores=0;
      for(const h of holes){
        let v=scoreMap[String(h.hole_no)];
        if(v==null)v=scoreMap[h.hole_no];
        if(Number.isFinite(Number(v))&&Number(v)>=1)validScores++;
      }
      if(validScores!==18)continue;

      const diff=friendlyRoundDiff(pd,scoreMap,holes,game);
      if(!Number.isFinite(diff))continue;

      const course=game.course_name||game.course||summary.course_name||'Golf course';
      const format=game.format||summary.format||'Friendly Game';
      const date=game.game_date||game.date||game.completed_at||summary.game_date||summary.date||new Date().toISOString();
      if(isTestHandicapRound({friendlyName:'Friendly Game — '+course,friendlyFormat:format}))continue;
      if(isGaryGudgeon()&&String(date).slice(0,10)<=GARY_HISTORY_CUTOFF)continue;

      const stats=friendlyRoundStats(pd,scoreMap,holes,game);

      if(existing){
        existing.diff=Math.round(diff*10)/10;
        existing.friendlyName='Friendly Game — '+course;
        existing.friendlyFormat=format;
        existing.date=date;
        existing.gross=stats.gross;
        existing.net=stats.net;
        existing.stableford=stats.stableford;
        existing.playingHcp=stats.playingHcp;
        continue;
      }

      rounds.push({
        diff:Math.round(diff*10)/10,
        source:'friendly',
        friendlyGameId:gid,
        friendlyName:'Friendly Game — '+course,
        friendlyFormat:format,
        date:date,
        gross:stats.gross,
        net:stats.net,
        stableford:stats.stableford,
        playingHcp:stats.playingHcp
      });
      added++;
    }
    return added;
  }

  let syncInProgress=false;
  async function syncRounds(showSuccessMessage=true){
    if(syncInProgress)return;
    syncInProgress=true;
    const m=getMember();
    const msg=document.getElementById('nlgsHcpSyncMsg');

    if(!m){
      if(msg)msg.textContent='Please log into NLGS first.';
      syncInProgress=false;
      return;
    }

    if(typeof sb==='undefined'||!sb||typeof sb.rpc!=='function'){
      if(msg)msg.textContent='NLGS database connection is not ready.';
      syncInProgress=false;
      return;
    }

    // Replace any stale result message at the start of every sync.
    if(msg)msg.textContent='';
    const btn=document.querySelector('#handicapTracker button[onclick="nlgsHcpSyncRounds()"]');
    if(btn){btn.disabled=true;btn.textContent='SYNCING…';}

    try{
      let rounds=getRounds();
       // Permanently exclude the two test competitions from handicap stats.
rounds=rounds.filter(r=>{
  const id=String(r.individualCompetitionId||'');
  const name=String(r.competitionName||'').toLowerCase();

  return !(
    id==='d7b3eb3e-6d0c-4715-999d-4aca51fc61b4' ||
    id==='2edcb886-1fda-4b40-a3cc-efcec090d95b' ||
    name.includes('testing competition') ||
    name.includes('stapleford test')
  );
});
      let competitionAdded=0;
      let friendlyAdded=0;

      // Existing competition import — unchanged in principle.
      const list=await sb.rpc('list_completed_competitions');
      if(list.error)throw list.error;

      const comps=Array.isArray(list.data)?list.data:[];

      for(const c of comps){
        const cid=String(c.id||c.competition_id||'');
        if(!cid)continue;
        const summaryDate=String(c.competition_date||c.date||'').slice(0,10);
        if(NLGS_TEST_COMPETITION_IDS.has(cid)||isTestHandicapRound({competitionId:cid,competitionName:c.name||c.competition_name||''}))continue;
        if(isGaryGudgeon()&&summaryDate&&summaryDate<=GARY_HISTORY_CUTOFF)continue;

        // Roger's verified master history already covers all rounds through
        // 16 October 2026; do not re-import those historical competition rounds.
        if(isRoger() && String(c.competition_date||c.date||'').slice(0,10)<=ROGER_HISTORY_CUTOFF)continue;

        if(rounds.some(r=>r.source==='competition'&&String(r.competitionId)===cid))
          continue;

        const detail=await sb.rpc('get_competition_scoring',{p_competition_id:cid});
        if(detail.error||!detail.data)continue;

        const data=detail.data;
        const comp=data.competition||c;
        const finalCompDate=String(comp.competition_date||comp.date||c.competition_date||c.date||'').slice(0,10);
        if(isTestHandicapRound({competitionId:cid,competitionName:comp.name||c.name||''}))continue;
        if(isGaryGudgeon()&&finalCompDate&&finalCompDate<=GARY_HISTORY_CUTOFF)continue;
        const meId=String(m.id||m.member_id||'');
        const leeCourse=String(comp.name||c.name||'').toLowerCase();
        if(meId===LEE_TURNER_ID &&
           (leeCourse.includes('rookery park')||leeCourse.includes('heacham manor'))){
          continue;
        }
        const myName=String(m.full_name||m.name||'').trim().toLowerCase();

        const p=(data.players||[]).find(x=>{
          const mid=String(x.member_id||x.member_uuid||x.memberId||'');
          const nm=String(x.name||'').trim().toLowerCase();
          return (mid&&mid===meId)||(nm&&nm===myName);
        });

        if(!p)continue;

        const scores=(data.scores||[]).filter(
          s=>String(s.competition_player_id)===String(p.id)
        );

        if(scores.length<18)continue;

// Roger's Barnham 2 result is already recorded correctly as 22.4.
// Do not import the automatic Barnham calculation, which produces 23.3.
const rogerMember = String(m.id||m.member_id||'') ===
  '39e93d56-4904-4287-85d0-06a9b0568898';

const isBarnham =
  String(comp.name||'').toLowerCase().includes('barnham');

const compDate =
  String(comp.competition_date||comp.date||'').slice(0,10);

if(rogerMember && isBarnham && compDate==='2026-09-14'){
  continue;
}

const diff=courseRoundDiff(p,scores,data.holes||[],comp);
if(!Number.isFinite(diff))continue;
if(meId===LEE_TURNER_ID){
  const leeName=String(comp.name||c.name||'').toLowerCase();
  const leeDate=String(comp.competition_date||comp.date||c.competition_date||c.date||'').slice(0,10);
  const leeDiff=Math.round(diff*10)/10;
  if(leeName.includes('gorleston')&&leeDiff===20.2)continue;
  if(leeName.includes('swaffham')&&leeDate==='2026-08-06'&&leeDiff===27.7)continue;
}

        rounds.push({
          diff:Math.round(diff*10)/10,
          source:'competition',
          competitionId:cid,
          competitionName:comp.name||c.name||'NLGS competition',
          date:comp.competition_date||comp.date||c.competition_date||c.date||comp.completed_at||c.completed_at||new Date().toISOString(),
          handicapIndexAtTime:Number.isFinite(Number(p.handicap_index))?Number(p.handicap_index):null
        });

        competitionAdded++;
      }
      // Roger's Barnham 2 correction.
      // The original competition import incorrectly produces 23.3.
      // The genuine round is the 22.4 manual entry dated 14/09/2026.
      if(String(m.id||m.member_id||'')==='39e93d56-4904-4287-85d0-06a9b0568898'){
        rounds=rounds.filter(r=>{
          const name=String(r.competitionName||'').toLowerCase();
          const date=String(r.date||'').slice(0,10);

          if(name.includes('barnham') &&
             date==='2026-09-14' &&
             Number(r.diff)===23.3){
            return false;
          }

          return true;
        });
      }
      // New: Friendly Game import.
       
      // Import completed Individual Competition rounds.
      try{
        const individualResult=await sb.rpc(
          'list_completed_individual_competition_rounds',
          {p_member_id:m.id}
        );

        if(!individualResult.error &&
           Array.isArray(individualResult.data)){

          for(const item of individualResult.data){
             const testCompetitionIds=[
  'd7b3eb3e-6d0c-4715-999d-4aca51fc61b4',
  '2edcb886-1fda-4b40-a3cc-efcec090d95b'
];

if(testCompetitionIds.includes(
  String(item.individual_competition_id||'')
))continue;
            const roundId=String(item.round_id||'');
            const comp=item.competition||{};
            const player=item.player||{};
            const scores=item.scores||[];
            const holes=item.holes||[];

            if(!roundId || scores.length!==18 || holes.length!==18)
              continue;

            const diff=courseRoundDiff(
              player,scores,holes,comp
            );

            if(!Number.isFinite(diff))continue;

            const existing=rounds.find(r=>
              r.source==='individual' &&
              String(r.individualCompetitionRoundId||'')===roundId
            );

            const entry={
              diff:Math.round(diff*10)/10,
              source:'individual',
              individualCompetitionRoundId:roundId,
              individualCompetitionId:item.individual_competition_id,
              competitionName:
                String(comp.name||'Individual Competition')+
                ' — Round '+item.round_no,
              date:comp.round_date,
              gross:scores.reduce((sum,s)=>sum+Number(s.strokes||0),0)
            };
            if(isTestHandicapRound(entry))continue;
            if(isGaryGudgeon()&&String(entry.date||'').slice(0,10)<=GARY_HISTORY_CUTOFF)continue;

            if(existing){
              Object.assign(existing,entry);
            }else{
              rounds.push(entry);
              competitionAdded++;
            }
          }
        }else if(individualResult.error){
          console.warn(
            'Individual Competition import skipped:',
            individualResult.error
          );
        }
      }catch(e){
        console.warn(
          'Individual Competition import skipped:',
          e
        );
      }


      // Import completed knockout matches into the same round history used by
      // Handicap Tracker and My Golf. Read-only; match scoring is not modified.
      let knockoutAdded=0;
      try{
        const credentials=window.nlgsLoginCredentials||null;
        if(credentials&&credentials.name&&credentials.pin){
          const invitationResult=await sb.rpc('get_my_knockout_invitations',{
            p_member_name:credentials.name,
            p_member_pin:credentials.pin
          });
          if(!invitationResult.error&&Array.isArray(invitationResult.data)){
            const meId=String(m.id||m.member_id||'');
            for(const invitation of invitationResult.data){
              if(String(invitation.competition_status||'').toLowerCase()!=='completed')continue;
              const cid=String(invitation.competition_id||'');
              if(!cid)continue;
              const drawResult=await sb.rpc('get_knockout_draw',{
                p_member_name:credentials.name,
                p_member_pin:credentials.pin,
                p_competition_id:cid
              });
              if(drawResult.error||!Array.isArray(drawResult.data))continue;
              for(const match of drawResult.data){
                if(String(match.match_status||'').toLowerCase()!=='completed')continue;
                const isA=String(match.player_a_id||'')===meId;
                const isB=String(match.player_b_id||'')===meId;
                if(!isA&&!isB)continue;
                const scoreData=jsonValue(match.score_data,{});
                const gross=isA?scoreData.gross_scores_a:scoreData.gross_scores_b;
                const courseHcp=isA?scoreData.course_handicap_a:scoreData.course_handicap_b;
                const holes=Array.isArray(scoreData.hole_data)?scoreData.hole_data:[];
                const teeData=scoreData.tee_data||{};
                if(!Array.isArray(gross))continue;
                const diff=knockoutRoundDiff(gross,holes,courseHcp,teeData);
                if(!Number.isFinite(diff))continue;
                const matchId=String(match.match_id||'');
                if(!matchId)continue;
                const existing=rounds.find(r=>r.source==='knockout'&&String(r.knockoutMatchId||'')===matchId);
                const entry={
                  diff:Math.round(diff*10)/10,
                  source:'knockout',
                  knockoutMatchId:matchId,
                  knockoutCompetitionId:cid,
                  competitionName:String(match.competition_name||invitation.competition_name||'Knockout')+' — '+String(match.round_name||'Match'),
                  date:match.competition_date||invitation.competition_date||match.scheduled_date||new Date().toISOString(),
                  gross:gross.reduce((sum,v)=>sum+(v==null?0:Number(v)||0),0),
                  holesPlayed:gross.filter(v=>v!=null&&Number.isFinite(Number(v))&&Number(v)>0).length,
                  resultSummary:match.result_summary||'Completed knockout match'
                };
                if(isTestHandicapRound(entry))continue;
                if(isGaryGudgeon()&&String(entry.date||'').slice(0,10)<=GARY_HISTORY_CUTOFF)continue;
                if(existing){
                  Object.assign(existing,entry);
                }else{
                  rounds.push(entry);
                  knockoutAdded++;
                }
              }
            }
          }else if(invitationResult.error){
            console.warn('Knockout handicap import skipped:',invitationResult.error);
          }
        }
      }catch(e){
        console.warn('Knockout handicap import skipped:',e);
      }

      try{
        friendlyAdded=await syncFriendlyGames(rounds,m);
      }catch(e){
        // Friendly sync must never stop the working competition sync.
        console.warn('Friendly Game handicap sync skipped:',e);
      }
      // Final Barnham 2 correction for Roger.
      if(String(m.id||m.member_id||'')==='39e93d56-4904-4287-85d0-06a9b0568898'){
        rounds=rounds.filter(r=>{
          const name=String(r.competitionName||'').toLowerCase();
          const date=String(r.date||'').slice(0,10);

          return !(name.includes('barnham') &&
                   date==='2026-09-14' &&
                   Number(r.diff)===23.3);
        });
      }
      rounds=rounds.filter(r=>!isTestHandicapRound(r));
      rounds=enforceRogerHistoryCutoff(rounds);
      rounds=enforceGaryHistoryCutoff(rounds);
      rounds.sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
      saveRounds(rounds);
cleanLeeTurnerRounds();
correctKnownRoundDates();
      const messages=[];
      if(competitionAdded)
        messages.push(competitionAdded+' competition round'+(competitionAdded===1?'':'s'));
      if(friendlyAdded)
        messages.push(friendlyAdded+' friendly game'+(friendlyAdded===1?'':'s'));
      if(knockoutAdded)
        messages.push(knockoutAdded+' knockout match'+(knockoutAdded===1?'':'es'));

      if(msg){
        // Only a sync explicitly requested by the player shows a success message.
        // Automatic background syncs must not keep re-showing the previous result.
        if(showSuccessMessage){
          const successMessage=messages.length
            ?messages.join(' and ')+' imported.'
            :'Sync complete — no new completed rounds.';
          // Keep the result visible until the next manual sync. This lets
          // the player read the import count without needing to catch a timer.
          msg.textContent=successMessage;
        }else{
          msg.textContent='';
        }
      }

      // Keep the official England Golf Handicap Index in members.handicap.
      // Historical tracker calculations must never overwrite the official value.
      render();
    }catch(e){
      if(msg)msg.textContent='Sync failed: '+String(e.message||e).slice(0,160);
    }finally{
      syncInProgress=false;
      if(btn){
        btn.disabled=false;
        btn.textContent='SYNC COMPLETED ROUNDS';
      }
    }
  }

  window.nlgsHcpRender=render;
  window.nlgsHcpSyncRounds=syncRounds;

  window.nlgsHcpAddRound=function(){
  const m=getMember();
  const i=document.getElementById('nlgsHcpDiff');
  const dateInput=document.getElementById('nlgsHcpDate');
  const msg=document.getElementById('nlgsHcpMsg');
  const v=parseFloat(i?i.value:'');
  const dateValue=dateInput?dateInput.value:'';

  if(!m){
    if(msg)msg.textContent='Please log into NLGS first.';
    return;
  }

  if(!Number.isFinite(v)){
    if(msg)msg.textContent='Enter a score differential.';
    return;
  }

  if(!dateValue){
    if(msg)msg.textContent='Please enter the round date.';
    return;
  }

  const r=getRounds();
  r.push({
    diff:Math.round(v*10)/10,
    source:'manual',
    date:dateValue+'T12:00:00'
  });

  r.sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  saveRounds(r);

  if(i)i.value='';
  if(msg)msg.textContent='Round added for '+(m.full_name||m.name)+'.';
  render();
};

    

    

  window.nlgsHcpRemoveRound=function(index){
    const m=getMember();
    if(!m)return;

    const rounds=getRounds();
    if(index<0||index>=rounds.length)return;

    const round=rounds[index];
    const label=round.friendlyName||round.competitionName||
      (round.source==='manual'?'Manual entry':'Round');
    if(!confirm('Clear Round '+(index+1)+' — '+label+'?'))return;

    rounds.splice(index,1);
    saveRounds(rounds);

    const msg=document.getElementById('nlgsHcpMsg');
    if(msg)msg.textContent='Round cleared.';
    render();
  };

  function install(){
    addStyles();
    buildSection();
    updateGarySyncCard();
    addHomeTile();
    addMyGolfButton();
    migrateOld();
    applyRogerHistoryReplacement();
    applyGaryHistoryReplacement();
    // Render the verified local history immediately so the homepage never
    // displays the pre-correction handicap during initialisation.
cleanLeeTurnerRounds();
correctKnownRoundDates();
    if(typeof window.show==='function'&&!window.nlgsHcpShowWrappedV3){
      const originalShow=window.show;
      window.show=function(id){
        originalShow(id);
        setTimeout(()=>{
          addHomeTile();
          updateGarySyncCard();
          if(id==='handicapTracker'||id==='mygolf')render();
        },0);
      };
      window.nlgsHcpShowWrappedV3=true;
    }

    render();
    setTimeout(addHomeTile,0);

    // Automatically sync after the player has actually logged in.
    // The handicap script can load before login, so a one-off timer is not
    // reliable. Hook the main app's openApp() and keep a short fallback.
    if(!window.nlgsHcpAutoSyncHooked){
      window.nlgsHcpAutoSyncHooked=true;

      const runAutoSync=()=>{
        if(getMember()){
          // Login may happen after this script initialises. Apply the verified
          // master list first, then sync only eligible post-cutoff rounds.
          applyGaryHistoryReplacement();
          if(isGaryGudgeon())render();
          if(typeof window.nlgsHcpSyncRounds==='function'){
            setTimeout(()=>{
              // Background sync silently; only the button click shows a result.
              try{ window.nlgsHcpSyncRounds(false); }catch(e){}
            },400);
          }
        }
      };

      // The main NLGS login calls openApp(member). This runs immediately
      // after a successful login, when nlgsMember is already stored.
      const wrapOpenApp=()=>{
        if(typeof window.openApp==='function'&&!window.nlgsHcpOpenAppWrapped){
          const originalOpenApp=window.openApp;
          window.openApp=function(m){
            const result=originalOpenApp.apply(this,arguments);
            setTimeout(()=>{
              addHomeTile();
              updateGarySyncCard();
              runAutoSync();
            },250);
            return result;
          };
          window.nlgsHcpOpenAppWrapped=true;
          return true;
        }
        return false;
      };

      wrapOpenApp();

      // Fallback for an already logged-in session or if openApp was not
      // available at the instant this script loaded.
      let attempts=0;
      const retry=setInterval(()=>{
        attempts++;
        wrapOpenApp();
        if(getMember()){
          runAutoSync();
          clearInterval(retry);
        }else if(attempts>=60){
          clearInterval(retry);
        }
      },500);

      // Re-sync when the app returns to the foreground.
      document.addEventListener('visibilitychange',()=>{
        if(document.visibilityState==='visible')runAutoSync();
      });
      window.addEventListener('pageshow',runAutoSync);
    }
  }

  if(document.readyState==='loading')
    document.addEventListener('DOMContentLoaded',install);
  else
    install();

})();

