(function(){
  console.log('NLGS FRIENDLY MULTI-SCORER TEST V15 ACTIVE');
  let multiStatus=null, finalising=false, exactScorerId='';
  let offlineStatusMessageShown=false;
  const unsavedDrafts={};
  const OFFLINE_QUEUE_KEY='nlgsFriendlyOfflineScoreQueueV1';
  let offlineSyncRunning=false;

  function readOfflineQueue(){
    try{
      const q=JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY)||'[]');
      return Array.isArray(q)?q:[];
    }catch(e){return [];}
  }
  function writeOfflineQueue(q){
    try{localStorage.setItem(OFFLINE_QUEUE_KEY,JSON.stringify(q));return true;}
    catch(e){console.error('Could not save offline golf scores locally',e);return false;}
  }
  function queueOfflineSubmission(game,login,hole,scores){
    const q=readOfflineQueue();
    const key=String(game.dbId)+'|'+String(login.name).toLowerCase()+'|'+String(hole);
    const item={key:key,gameId:game.dbId,memberName:login.name,hole:Number(hole),scores:scores,savedAt:Date.now()};
    const i=q.findIndex(x=>x&&x.key===key);
    if(i>=0)q[i]=item;else q.push(item);
    q.sort((a,b)=>Number(a.hole)-Number(b.hole)||Number(a.savedAt)-Number(b.savedAt));
    return writeOfflineQueue(q);
  }
  async function syncOfflineQueue(){
    if(offlineSyncRunning||!navigator.onLine)return;
    const login=credentials();
    if(!login.name||!login.pin)return;
    let q=readOfflineQueue();
    if(!q.length)return;
    offlineSyncRunning=true;
    try{
      while(q.length&&navigator.onLine){
        const item=q[0];
        if(String(item.memberName||'').toLowerCase()!==String(login.name||'').toLowerCase()){
          console.warn('Offline scores are waiting for the original scorer to log back in.');
          break;
        }
        const result=await sb.rpc('save_friendly_hole_submission',{
          p_friendly_game_id:item.gameId,
          p_member_name:login.name,
          p_member_pin:login.pin,
          p_hole_no:Number(item.hole),
          p_scores:item.scores
        });
        if(result.error)throw result.error;
        if(result.data?.error)throw new Error(result.data.error);
        q.shift();
        writeOfflineQueue(q);
      }
      if(!q.length){
        try{await refreshStatus();}catch(e){console.warn('Scores synced, but status refresh failed',e);}
        if(typeof toast==='function')toast('Offline scores synchronised successfully.');
      }
    }catch(e){
      console.warn('Offline score synchronisation paused; scores remain saved on this device.',e);
    }finally{offlineSyncRunning=false;}
  }
  window.addEventListener('online',function(){setTimeout(syncOfflineQueue,800);});
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&navigator.onLine)syncOfflineQueue();});
  setTimeout(syncOfflineQueue,1800);

  function credentials(){
    try{
      const m=JSON.parse(sessionStorage.getItem('nlgsMember')||'null');
      const name=m?.full_name||m?.name||document.getElementById('loginName')?.value?.trim()||'';
      const pin=window.nlgsLoginCredentials?.pin||document.getElementById('loginPin')?.value?.trim()||'';
      if(name&&pin){
        window.nlgsLoginCredentials={name:name,pin:pin};
        if(!window.nlgsTestMember) window.nlgsTestMember=m;
        exactScorerId=String(m?.id||m?.member_id||m?.scorer_member_id||exactScorerId||'');
        return {name:name,pin:pin};
      }
    }catch(e){}
    return window.nlgsLoginCredentials||{};
  }

  async function resolveExactScorer(){
    const login=credentials();
    if(!login.name||!login.pin) return '';
    try{
      const r=await sb.rpc('login_member',{p_full_name:login.name,p_pin:login.pin});
      if(!r.error&&Array.isArray(r.data)&&r.data.length){
        const m=r.data[0];
        exactScorerId=String(m.id||m.member_id||m.scorer_member_id||'');
        window.nlgsTestMember=m;
      }
    }catch(e){}
    return exactScorerId;
  }

  function round(){return typeof getFriendlyRound==='function'?getFriendlyRound():null;}
  function rowsFor(p,h){
    return Array.isArray(multiStatus?.submissions)?multiStatus.submissions.filter(r=>Number(r.player_index)===Number(p)&&Number(r.hole_no)===Number(h)):[];
  }
  function scorerKey(r){return String(r.scorer_member_id||r.scorer_id||r.scorer_name||r.member_name||'');}

  function rowsForScorerAtHole(key,h){
    return (Array.isArray(multiStatus?.submissions)?multiStatus.submissions:[])
      .filter(function(r){
        return scorerKey(r)===key && Number(r.hole_no)===Number(h);
      });
  }

  function ownSubmission(p,h){
    const rows=rowsFor(p,h);
    if(exactScorerId){
      const hit=rows.find(r=>String(r.scorer_member_id||r.scorer_id||'')===String(exactScorerId));
      if(hit)return hit;
    }
    const m=window.nlgsTestMember||{};
    const ids=[m.id,m.member_id,m.scorer_member_id].filter(Boolean).map(String);
    if(ids.length){
      const hit=rows.find(r=>ids.includes(String(r.scorer_member_id||r.scorer_id||'')));
      if(hit)return hit;
    }
    return null;
  }

  function expectedScore(game,index,hole){
    try{
      const hd=friendlyHoleData(game,hole),pd=(game.playerData||[])[index]||{};
      const shots=friendlyShotsOnHole(pd.playingHandicap,hd.stroke_index);
      return Math.max(1,Math.min(15,Number(hd.par||0)+Number(shots||0)));
    }catch(e){return '';}
  }

  function holeScorers(game,h){
    const map={};
    game.players.forEach(function(_,index){
      rowsFor(index,h).forEach(function(row){
        const key=scorerKey(row);
        if(key){
          if(!map[key])map[key]={key:key,count:0};
          map[key].count++;
        }
      });
    });
    return Object.values(map);
  }

  function agreedScore(game,p,h){
    const rs=rowsFor(p,h);
    const scorers=holeScorers(game,h);
    if(!scorers.length)return null;
    if(scorers.some(function(s){return s.count<game.players.length;}))return null;

    const values=[...new Set(rs.map(function(r){return Number(r.strokes);}))]
      .filter(function(v){return Number.isFinite(v);});
    return values.length===1?values[0]:null;
  }

  function roundCompletion(game){
    const byScorer={};
    const submissions=Array.isArray(multiStatus?.submissions)?multiStatus.submissions:[];
    submissions.forEach(function(row){
      const key=scorerKey(row);
      const p=Number(row.player_index),h=Number(row.hole_no);
      if(!key||p<0||p>=game.players.length||h<1||h>18)return;
      if(!byScorer[key])byScorer[key]={key:key,pairs:new Set(),holes:new Set()};
      byScorer[key].pairs.add(h+'|'+p);
    });

    const scorers=Object.values(byScorer).map(function(s){
      const completedHoles=[];
      for(let h=1;h<=18;h++){
        let complete=true;
        for(let p=0;p<game.players.length;p++){
          if(!s.pairs.has(h+'|'+p)){complete=false;break;}
        }
        if(complete)completedHoles.push(h);
      }
      s.completedHoles=completedHoles.length;
      s.count=s.pairs.size;
      return s;
    });

    const expectedCount = Math.max(1, Math.min(game.players.length, Number(game.scorerCount) || 1));
const incompleteScorers = scorers.filter(function(s){return s.completedHoles < 18;});
const missingScorers = Math.max(0, expectedCount - scorers.length);
    let agreed=0,disputes=0;
    for(let h=1;h<=18;h++){
      const hs=holeStatus(game,h);
      if(hs.agreed)agreed++;
      disputes+=hs.conflicts.length;
    }
    return {
      scorers:scorers,
      incompleteScorers:incompleteScorers,
      scorerCount:scorers.length,
      agreed:agreed,
      disputes:disputes,
      
complete:scorers.length===expectedCount && missingScorers===0 && incompleteScorers.length===0 && agreed===18 && disputes===0

    };
  }

  
  function holeStatus(game,h){
    const conflicts=[];
    const submissions=Array.isArray(multiStatus?.submissions)?multiStatus.submissions:[];
    const expectedScorers=[...new Set(submissions.map(scorerKey).filter(Boolean))];
    const scorers=holeScorers(game,h);
    const incomplete=expectedScorers.filter(function(key){
      return rowsForScorerAtHole(key,h).length<game.players.length;
    }).length;

    game.players.forEach(function(player,index){
      const rs=rowsFor(index,h);
      const values=[...new Set(rs.map(function(r){return Number(r.strokes);}))]
        .filter(function(v){return Number.isFinite(v);});
      if(values.length>1)conflicts.push({player:player,values:values});
    });

    return {
      missing:incomplete?['Missing score submissions']:[],
      conflicts:conflicts,
      agreed:expectedScorers.length>0 && incomplete===0 &&
        scorers.length===expectedScorers.length && conflicts.length===0,
      scorerCount:scorers.length,
      incomplete:incomplete
    };
  }


  function lockFinalisedRound(){
    if(String(multiStatus?.game_status||'').toLowerCase()!=='complete')return;
    document.querySelectorAll('.friendly-hole-score').forEach(function(input){
      input.disabled=true;
    });
    document.querySelectorAll('#friendlyHoleGrid button,#friendlyHolePlayers button,.cs-score-card button').forEach(function(btn){
      btn.disabled=true;
    });
    const save=document.getElementById('friendlySaveAllBtn');
    if(save){
      save.disabled=true;
      save.textContent='🔒 ROUND FINALISED';
    }
    const final=document.getElementById('friendlyFinaliseBtn');
    if(final)final.style.display='none';
  }

  function syncScoreCards(){
    const game=round(); if(!game?.dbId)return;
    const hole=Number(game.currentHole||1);
    const current=holeStatus(game,hole);
    const conflictByPlayer={};
    current.conflicts.forEach(function(x){
      const index=game.players.indexOf(x.player);
      if(index>=0)conflictByPlayer[index]=x.values;
    });

    document.querySelectorAll('.friendly-hole-score').forEach(function(input){
      const index=Number(input.dataset.player),own=ownSubmission(index,hole);
      const card=input.closest('.cs-score-card')||input.closest('.card')||input.parentElement?.parentElement;
      if(card)card.classList.remove('saved');
      const status=card?.querySelector?.('.cs-score-status');
      const smalls=card?.querySelectorAll?.('.small');
      const helper=smalls?.length?smalls[smalls.length-1]:null;

      const draft=unsavedDrafts[hole]?.[index];
      const savedValue=own?String(Number(own.strokes)):'';
      const expected=String(expectedScore(game,index,hole));
      const conflict=conflictByPlayer[index];

      if(draft!==undefined){
        input.value=String(draft);
        if(card)card.classList.add('saved');
        if(conflict){
          if(status)status.textContent='⚠️ Discrepancy';
          if(helper)helper.textContent='Scores entered: '+conflict.join(' / ')+' • agree before finalising';
        }else{
          if(status)status.textContent='Changed — not saved';
          if(helper)helper.textContent='Changed score • press SAVE GROUP SCORES';
        }
        return;
      }

      if(own){
        input.value=savedValue;
        if(card)card.classList.add('saved');
        if(conflict){
          if(status)status.textContent='⚠️ Discrepancy';
          if(helper)helper.textContent='Scores entered: '+conflict.join(' / ')+' • agree before finalising';
        }else{
          if(status)status.textContent='Saved';
          if(helper)helper.textContent='Saved score • use + / − or swipe ← / →';
        }
      }else{
        input.value=expected;
        if(conflict){
          if(status)status.textContent='⚠️ Discrepancy';
          if(helper)helper.textContent='Scores entered: '+conflict.join(' / ')+' • agree before finalising';
        }else{
          if(status)status.textContent='Not entered';
          if(helper)helper.textContent='Expected handicap score • use + / − or swipe ← / →';
        }
      }
    });
    lockFinalisedRound();
  }

  function syncLeaderboard(){
    const game=round(),list=document.getElementById('friendlyPlayersList');
    if(!game||!list||!Array.isArray(game.players))return;
    const isBetterBall=String(game.format||'').trim().toLowerCase()==='2 ball better ball';
    const medal=String(game.format||'').toLowerCase()==='medal';
    // Preserve the selected Better Ball format across status refreshes.
    // The local round/setup selection must win over a stale Stableford value
    // left on the live game object.
    let savedBetterBallFormat='';
    try{
      const savedRound=JSON.parse(localStorage.getItem('nlgsFriendlyRound')||'null');
      if(savedRound && String(savedRound.format||'').trim().toLowerCase()==='2 ball better ball'){
        savedBetterBallFormat=savedRound.betterBallScoringFormat||savedRound.better_ball_scoring_format||'';
      }
    }catch(e){}
    const betterBallFormat=savedBetterBallFormat||window.nlgsPendingBetterBallScoringFormat||game.betterBallScoringFormat||game.better_ball_scoring_format||'Stableford';
    const betterBallMedal=String(betterBallFormat).trim().toLowerCase()==='medal';

    /*
      2 BALL BETTER BALL
      Keep the existing player-by-player scoring/agreement system.
      The only change here is the finished-results presentation:
      - completed 2 Ball Better Ball result at the top
      - 3s & 5s results immediately underneath
      - existing pair leaderboard remains underneath
    */
    if(isBetterBall){
      function getBetterBallPairs(){
        const candidates=[game.pairs,game.betterBallPairs];
        for(const c of candidates){
          if(Array.isArray(c)&&c.length===2&&c.every(function(x){return Array.isArray(x)&&x.length===2;}))return c;
        }
        const pd=Array.isArray(game.playerData)?game.playerData:[];
        const p1=[],p2=[];
        pd.forEach(function(x,i){
          if(Number(x?.pair)===1)p1.push(i);
          else if(Number(x?.pair)===2)p2.push(i);
        });
        if(p1.length===2&&p2.length===2)return [p1,p2];
        try{
          const saved=JSON.parse(localStorage.getItem('nlgsBetterBallPairs')||'null');
          if(Array.isArray(saved)&&saved.length===2&&saved.every(function(x){return Array.isArray(x)&&x.length===2;}))return saved;
        }catch(e){}
        return null;
      }

      function scoreForPlayer(index,hole){
        const score=agreedScore(game,index,hole);
        return score===null?null:Number(score);
      }

      const pairs=getBetterBallPairs();
      if(pairs){
        const teams=pairs.map(function(pair,teamIndex){
          let points=0,net=0,holes=0;
          for(let h=1;h<=18;h++){
            const playerPoints=pair.map(function(index){
              const score=scoreForPlayer(index,h);
              if(score===null)return null;
              try{
                const hd=friendlyHoleData(game,h),pd=(game.playerData||[])[index]||{};
                const shots=friendlyShotsOnHole(pd.playingHandicap,hd.stroke_index);
                return betterBallMedal ? score-shots : (Number(friendlyPoints(score,hd.par,shots))||0);
              }catch(e){return 0;}
            });
            if(playerPoints[0]===null||playerPoints[1]===null)continue;
            holes++;
            if(betterBallMedal) net+=Math.min(playerPoints[0],playerPoints[1]);
            else points+=Math.max(playerPoints[0],playerPoints[1]);
          }
          return {
            pair:pair,
            names:pair.map(function(index){return game.players[index];}),
            points:points,
            net:net,
            holes:holes,
            teamIndex:teamIndex
          };
        });

        teams.sort(function(a,b){
          if(betterBallMedal){if(a.net!==b.net)return a.net-b.net;}
          else if(a.points!==b.points)return b.points-a.points;
          return a.teamIndex-b.teamIndex;
        });

        const fullyAgreed=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18].filter(function(h){
          return game.players.every(function(_,i){return agreedScore(game,i,h)!==null;});
        }).length;

        const roundComplete=fullyAgreed===18 && teams.length===2 && teams.every(function(t){return t.holes===18;});

        let resultHtml='';
        if(roundComplete){
          const winningTotal=betterBallMedal?teams[0].net:teams[0].points;
          const winners=teams.filter(function(x){return (betterBallMedal?x.net:x.points)===winningTotal;});
          const winnerNames=winners.map(function(x){return x.names.join(' & ');}).join(' / ');
          resultHtml=
            '<div data-nlgs-bb-result="1" class="card" style="margin:0 0 12px;background:#f8faf7;border:1px solid #9bc4b1;text-align:center">'+
              '<div class="label">2 BALL BETTER BALL RESULT — '+(betterBallMedal?'MEDAL':'STABLEFORD')+'</div>'+
              '<div style="font-size:30px;margin:4px 0">🏆</div>'+
              '<div style="font-size:20px;font-weight:800">'+winnerNames+'</div>'+
              '<div class="small" style="margin-top:4px">'+(betterBallMedal?'Net '+winningTotal+' net strokes':winningTotal+' points')+(winners.length>1?' • TIED':'')+'</div>'+
            '</div>';
        }

        let sideHtml='';
        if(roundComplete && game.include3s5s){
          const sideRows=game.players.map(function(name,pi){
            const pd=(game.playerData||[])[pi]||{};
            let strokes3=0,points5=0,has3=false,has5=false;
            for(let h=1;h<=18;h++){
              const score=agreedScore(game,pi,h);
              if(score===null)continue;
              const hd=friendlyHoleData(game,h);
              if(Number(hd.par)===3){
                strokes3+=Number(score);
                has3=true;
              }
              if(Number(hd.par)===5){
                const shots=friendlyShotsOnHole(pd.playingHandicap,hd.stroke_index);
                points5+=Number(friendlyPoints(Number(score),5,shots))||0;
                has5=true;
              }
            }
            return {name:name,strokes3:strokes3,points5:points5,has3:has3,has5:has5};
          });

          const threeRows=sideRows.filter(function(x){return x.has3;});
          const fiveRows=sideRows.filter(function(x){return x.has5;});
          if(threeRows.length||fiveRows.length){
            let threeHtml='—',fiveHtml='—';
            if(threeRows.length){
              const best3=Math.min.apply(null,threeRows.map(function(x){return x.strokes3;}));
              threeHtml=threeRows.map(function(x){
                const mark=x.strokes3===best3?' 🏆':'';
                return '<div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><span>'+x.name+mark+'</span><b>'+x.strokes3+' strokes</b></div>';
              }).join('');
            }
            if(fiveRows.length){
              const best5=Math.max.apply(null,fiveRows.map(function(x){return x.points5;}));
              fiveHtml=fiveRows.map(function(x){
                const mark=x.points5===best5?' 🏆':'';
                return '<div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><span>'+x.name+mark+'</span><b>'+x.points5+' points</b></div>';
              }).join('');
            }
            sideHtml=
              '<div data-nlgs-3s5s-result="1" class="card" style="margin:0 0 12px">'+
                '<div class="row"><h3 style="margin:0">3s &amp; 5s RESULTS</h3><span class="pill">SIDE GAME</span></div>'+
                '<div class="small" style="margin:6px 0 10px">3s = lowest total strokes on par 3s • 5s = highest Stableford points on par 5s • 🏆 = winner</div>'+
                (threeRows.length?'<div style="padding-top:4px"><b>3s</b>'+threeHtml+'</div>':'')+
                (fiveRows.length?'<div style="padding-top:12px"><b>5s</b>'+fiveHtml+'</div>':'')+
              '</div>';
          }
        }

        list.innerHTML=resultHtml+sideHtml+teams.map(function(x,i){
          const value=x.holes?(betterBallMedal?'Net '+x.net:x.points+' pts'):'—';
          const names=x.names.join(' & ');
          return '<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)">'+
            '<div><b>'+String(i+1)+'. '+names+'</b>'+
            '<div class="small">2 Ball Better Ball — '+(betterBallMedal?'Medal':'Stableford')+' • '+x.holes+'/18 agreed • '+value+'</div></div>'+
            '<span class="pill">'+value+'</span></div>';
        }).join('');

        document.getElementById('friendlyLeaderboardTitle').textContent=fullyAgreed===18?'FINAL LEADERBOARD':'AGREED SCORES ONLY';
        document.getElementById('friendlyLeaderboardSub').textContent=fullyAgreed+'/18 holes fully agreed';
        if(!teams.some(function(x){return x.holes>0;})){
          list.innerHTML='<div class="small" style="padding:12px 0">No scores are counted yet. A hole is counted only when all four scorers have entered the same scores.</div>';
        }
        return;
      }
    }
NLGS FRIENDLY MATCHPLAY DISPLAY FIX

This is a small code block to insert into nlgs-friendly-v15-patch.js.
Do not replace the whole file with this snippet.

In GitHub, open nlgs-friendly-v15-patch.js and choose Edit.
Find this exact line:

    const data=game.players.map(function(player,index){

Paste the complete code block below immediately ABOVE that line.
Leave the existing line and all other code in place, then commit the change.

    // FRIENDLY MATCHPLAY DISPLAY — uses only fully agreed hole scores.
    const matchPlay = /match\s*play|matchplay/i.test(String(game.format || ''));
    if (matchPlay && game.players.length === 2) {
      const playerData = Array.isArray(game.playerData) ? game.playerData : [];
      const playingHcps = game.players.map((_, i) => Math.max(0, Number(playerData[i]?.playingHandicap) || 0));
      const lowestHcp = Math.min.apply(null, playingHcps);
      const relativeHcps = playingHcps.map(hcp => Math.max(0, hcp - lowestHcp));

      let holesWon = [0, 0];
      let halved = 0;
      let holesPlayed = 0;
      let gross = [0, 0];

      for (let hole = 1; hole <= 18; hole++) {
        // agreedScore returns a value only when all submitted scorers agree.
        const scores = game.players.map((_, i) => {
          const value = agreedScore(game, i, hole);
          return value === null ? null : Number(value);
        });
        if (scores[0] === null || scores[1] === null) continue;

        holesPlayed++;
        gross[0] += scores[0];
        gross[1] += scores[1];

        const holeData = friendlyHoleData(game, hole);
        const netScores = scores.map((score, i) =>
          score - friendlyShotsOnHole(relativeHcps[i], holeData.stroke_index)
        );

        if (netScores[0] < netScores[1]) holesWon[0]++;
        else if (netScores[1] < netScores[0]) holesWon[1]++;
        else halved++;
      }

      const difference = holesWon[0] - holesWon[1];
      const holesRemaining = Math.max(0, 18 - holesPlayed);
      const matchFinished = difference !== 0 && Math.abs(difference) > holesRemaining;

      const safeName = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[ch]));

      let matchPosition = difference === 0
        ? 'ALL SQUARE'
        : safeName(game.players[difference > 0 ? 0 : 1]) + ' ' + Math.abs(difference) + ' UP';

      if (matchFinished) {
        matchPosition = safeName(game.players[difference > 0 ? 0 : 1]) +
          ' WINS ' + Math.abs(difference) + ' & ' + holesRemaining;
      }

      list.innerHTML =
        '<div class="card" style="margin:0 0 12px;border:2px solid var(--green2);text-align:center">' +
          '<div class="label">MATCHPLAY POSITION</div>' +
          '<div style="font-size:27px;font-weight:850;color:var(--green);margin:5px 0">' +
            matchPosition +
          '</div>' +
          '<div class="small">' +
            (matchFinished ? 'MATCH FINISHED' : holesPlayed + '/18 holes agreed') +
            ' · ' + halved + ' halved' +
          '</div>' +
        '</div>' +
        game.players.map((player, i) => {
          const position = holesWon[i] > holesWon[1 - i]
            ? (holesWon[i] - holesWon[1 - i]) + ' UP'
            : holesWon[i] === holesWon[1 - i]
              ? 'ALL SQUARE'
              : (holesWon[1 - i] - holesWon[i]) + ' DOWN';

          return '<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)">' +
            '<div><b>' + safeName(player) + '</b>' +
            '<div class="small">Playing HCP ' + playingHcps[i] +
            ' · Matchplay HCP ' + relativeHcps[i] +
            ' · ' + holesWon[i] + ' holes won · ' + gross[i] + ' gross</div></div>' +
            '<span class="pill">' + position + '</span></div>';
        }).join('');

      document.getElementById('friendlyLeaderboardTitle').textContent =
        matchFinished ? 'MATCH FINISHED' : 'MATCHPLAY POSITION';
      document.getElementById('friendlyLeaderboardSub').textContent =
        holesPlayed + '/18 holes agreed';

      if (holesPlayed === 0) {
        list.innerHTML =
          '<div class="small" style="padding:12px 0">' +
          'No agreed scores yet. Matchplay position will appear when both players’ scores are agreed.' +
          '</div>';
      }
      return;
    }

    const data=game.players.map(function(player,index){
      let gross=0,points=0,holes=0;
      for(let h=1;h<=18;h++){
        const score=agreedScore(game,index,h); if(score===null)continue;
        holes++; gross+=Number(score)||0;
        try{
          const hd=friendlyHoleData(game,h),pd=(game.playerData||[])[index]||{};
          const shots=friendlyShotsOnHole(pd.playingHandicap,hd.stroke_index);
          points+=Number(friendlyPoints(Number(score),hd.par,shots))||0;
        }catch(e){}
      }
      const playerData=(game.playerData||[])[index]||{};
      const playingHandicap=Number(playerData.playingHandicap)||0;
      return {player:player,pd:playerData,gross:gross,net:gross-playingHandicap,points:points,holes:holes};
    });
    data.sort(function(a,b){
      if(medal){if(a.holes!==b.holes)return b.holes-a.holes;return a.net-b.net;}
      if(a.points!==b.points)return b.points-a.points;return a.gross-b.gross;
    });
    const fullyAgreed=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18].filter(function(h){
      return game.players.every(function(_,i){return agreedScore(game,i,h)!==null;});
    }).length;
    list.innerHTML=data.map(function(x,i){
      const signedNet=(x.net>0?'+':'')+x.net;
      const value=medal?(x.holes?signedNet+' net':'—'):x.points+' pts';
      const detail=medal?(x.holes?x.gross+' gross − PH '+(x.pd.playingHandicap??0)+' = '+signedNet+' net':'No agreed scores yet'):(x.holes+'/18 agreed • '+value);
      return '<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><div><b>'+(i+1)+'. '+x.player+'</b><div class="small">'+(medal?detail:'PH '+(x.pd.playingHandicap??'—')+' • '+detail)+'</div></div><span class="pill">'+value+'</span></div>';
    }).join('');
    document.getElementById('friendlyLeaderboardTitle').textContent=fullyAgreed===18?'FINAL LEADERBOARD':'AGREED SCORES ONLY';
    document.getElementById('friendlyLeaderboardSub').textContent=fullyAgreed+'/18 holes fully agreed';
    if(!data.some(x=>x.holes>0))list.innerHTML='<div class="small" style="padding:12px 0">No scores are counted yet. A hole is counted only when all four scorers have entered the same scores.</div>';
  }

  function syncHoleGrid(){
    const game=round(),grid=document.getElementById('friendlyHoleGrid');
    if(!game||!grid)return;
    [...grid.querySelectorAll('button')].forEach(function(btn,i){
      const h=i+1;
      // The tick is local to this scorer: it appears only after this phone's
      // logged-in scorer has submitted a score for every player on this hole.
      // Do not use agreedScore here, because that depends on other scorers.
      const ok=!!exactScorerId && game.players.every(function(_,p){
        return ownSubmission(p,h)!==null;
      });
      const active=h===Number(game.currentHole||1);
      btn.textContent=String(h)+(ok?' ✓':'');
      btn.style.background=active?'var(--green)':(ok?'#e8f2ed':'#fff');
      btn.style.color=active?'#fff':'var(--ink)';
    });
  }

  function ensureAgreement(){
    const game=round(); if(!game?.dbId)return;
    let card=document.getElementById('friendlyAgreementCard');
    const save=document.getElementById('friendlySaveAllBtn'); if(!save)return;
    if(!card){
      card=document.createElement('div');card.id='friendlyAgreementCard';card.className='card';
      card.innerHTML='<div class="row"><h3 style="margin:0">SCORE AGREEMENT</h3><span class="pill" id="friendlyAgreementPill">Checking…</span></div><div id="friendlyAgreementBody" class="small" style="margin-top:8px"></div><button id="friendlyFinaliseBtn" class="btn" style="display:none;margin-top:12px" onclick="nlgsFinaliseFriendlyRound()">FINALISE ROUND</button>';
      save.parentNode.parentNode.insertBefore(card,save.parentNode.parentNode.children[1]||null);
    }
    let agreed=0,missing=0,conflicts=0;
    for(let h=1;h<=18;h++){const s=holeStatus(game,h);if(s.agreed)agreed++;missing+=s.missing.length;conflicts+=s.conflicts.length;}
    const current=holeStatus(game,Number(game.currentHole||1));
    const pill=document.getElementById('friendlyAgreementPill'),body=document.getElementById('friendlyAgreementBody'),final=document.getElementById('friendlyFinaliseBtn');
    if(current.conflicts.length){
      pill.textContent='AWAITING AGREEMENT';
      body.innerHTML='One or more player scores differ. The discrepancy is shown on the affected player card.<br>Both scores are retained until the scorers agree.';
    }else if(!current.scorerCount){
      pill.textContent='AWAITING SCORES';
      body.innerHTML='No scorer has submitted Hole '+game.currentHole+' yet.';
    }else if(current.incomplete){
      pill.textContent='AWAITING SCORES';
      body.innerHTML=current.scorerCount+' scorer'+(current.scorerCount===1?'':'s')+' started this hole. Waiting for all submitted scorers to complete their four scores.';
    }else if(current.agreed){
      pill.textContent='✓ AGREED';
      body.innerHTML=current.scorerCount+' scorer'+(current.scorerCount===1?'':'s')+' submitted Hole '+game.currentHole+' and the scores agree.';
    }

    body.innerHTML+='<br><br><b>'+agreed+' / 18 holes agreed</b><br>'+current.scorerCount+' scorer'+(current.scorerCount===1?'':'s')+' submitted this hole • '+conflicts+' disputed player/hole score'+(conflicts===1?'':'s')+'.';
    const completion=roundCompletion(game);
    if(completion.complete){
      body.innerHTML+='<br><br><b>18 / 18 holes agreed ✓</b><br>'+completion.scorerCount+' scorers completed all 18 holes.<br>All agreed scores are ready for the final leaderboard.';
      final.style.display='block';
    }else{
      final.style.display='none';
      
      if(completion.missingScorers > 0 || completion.incompleteScorers.length > 0){
        body.innerHTML+='<br><br><b>Round not complete — awaiting scorer</b><br>';
        if(completion.missingScorers > 0){
          body.innerHTML+=completion.missingScorers+' selected scorer'+(completion.missingScorers===1?' has':'s have')+' not submitted scores yet.<br>';
        }
        if(completion.incompleteScorers.length > 0){
          body.innerHTML+=completion.incompleteScorers.length+' scorer'+(completion.incompleteScorers.length===1?' still has':'s still have')+' holes to complete.';
        }
      }
    }
  }

  function captureDraft(input){
    if(!input?.classList?.contains('friendly-hole-score')) return;
    const game=round();
    if(!game)return;
    const hole=Number(game.currentHole||1);
    const index=Number(input.dataset.player);
    const value=Number(input.value);
    if(!Number.isInteger(value)||value<1||value>15)return;
    if(!unsavedDrafts[hole])unsavedDrafts[hole]={};
    unsavedDrafts[hole][index]=value;
    input.dataset.manualEdit='1';
    syncScoreCards();
  }

  document.addEventListener('input',function(e){
    if(e.target?.classList?.contains('friendly-hole-score')) captureDraft(e.target);
  },true);

  document.addEventListener('change',function(e){
    if(e.target?.classList?.contains('friendly-hole-score')) captureDraft(e.target);
  },true);

  document.addEventListener('click',function(e){
    const btn=e.target?.closest?.('button');
    if(!btn)return;
    const card=btn.closest?.('.cs-score-card');
    if(!card)return;
    const input=card.querySelector('.friendly-hole-score');
    if(input)setTimeout(function(){captureDraft(input);},0);
  },true);

  async function refreshStatus(){
    const game=round(),login=credentials();if(!game?.dbId||!login.name||!login.pin)return null;
    // Keep the selected format safe across status refreshes. A network failure
    // must not replace the local Medal/Stableford choice or blank the current UI.
    let selectedFormat='';
    try{
      const savedRound=JSON.parse(localStorage.getItem('nlgsFriendlyRound')||'null');
      selectedFormat=savedRound?.betterBallScoringFormat||savedRound?.better_ball_scoring_format||
        game.betterBallScoringFormat||game.better_ball_scoring_format||
        window.nlgsPendingBetterBallScoringFormat||'';
    }catch(e){
      selectedFormat=game.betterBallScoringFormat||game.better_ball_scoring_format||
        window.nlgsPendingBetterBallScoringFormat||'';
    }
    try{
      await resolveExactScorer();
      const r=await sb.rpc('get_friendly_submission_status',{p_friendly_game_id:game.dbId,p_member_name:login.name,p_member_pin:login.pin});
      if(r.error)throw r.error;
      if(r.data?.error)throw new Error(r.data.error);
      offlineStatusMessageShown=false;
      multiStatus=r.data;
      syncScoreCards();syncLeaderboard();syncHoleGrid();ensureAgreement();lockFinalisedRound();
      return r.data;
    }catch(e){
      const networkFailure=e instanceof TypeError||/failed to fetch|network|offline|load failed/i.test(String(e?.message||e));
      if(!networkFailure)throw e;
      // Expected while on the course without signal: keep the last known status
      // and local round intact, and let the offline queue retry after reconnect.
      console.warn('Better Ball status refresh unavailable; keeping local scores until connection returns.');
      if(!offlineStatusMessageShown&&typeof toast==='function'){
        offlineStatusMessageShown=true;
        toast('Offline: scores remain on this device and will synchronise when connected.');
      }
      return multiStatus;
    }finally{
      if(selectedFormat){
        game.betterBallScoringFormat=selectedFormat;
        game.better_ball_scoring_format=selectedFormat;
        window.nlgsPendingBetterBallScoringFormat=selectedFormat;
        try{
          const savedRound=JSON.parse(localStorage.getItem('nlgsFriendlyRound')||'null');
          if(savedRound&&String(savedRound.format||'').trim().toLowerCase()==='2 ball better ball'){
            savedRound.betterBallScoringFormat=selectedFormat;
            localStorage.setItem('nlgsFriendlyRound',JSON.stringify(savedRound));
          }
        }catch(e){}
      }
    }
  }

  async function saveMulti(){
    if(String(multiStatus?.game_status||'').toLowerCase()==='complete'){
      throw new Error('This round has been finalised. Scores can no longer be changed.');
    }
    const game=round(),login=credentials();
    if(!game?.dbId)throw new Error('Friendly game database record not found.');
    if(!login.name||!login.pin)throw new Error('Please log in before scoring.');
        const inputs=[...document.querySelectorAll('#friendlyHolePlayers .friendly-hole-score')];
    const playerCount=Array.isArray(game.players)?game.players.length:0;
    if(!playerCount||inputs.length!==playerCount)throw new Error('The scoring screen does not match this game’s player list. Reopen this game from View Fixtures.');
    const scores=inputs.map((input,index)=>({
      player_index:Number(input.dataset.player),
      strokes:Number(input.value)
    }));
        if(scores.some((x,index)=>x.player_index!==index||!Number.isInteger(x.strokes)||x.strokes<1||x.strokes>15))throw new Error('The player order or a score is invalid. Reopen this game from View Fixtures.');
    const hole=Number(game.currentHole||1);
    let savedOffline=false;
    if(!navigator.onLine){
      if(!queueOfflineSubmission(game,login,hole,scores))throw new Error('Could not save scores on this device. Check available storage and try again.');
      savedOffline=true;
    }else{
      try{
        const r=await sb.rpc('save_friendly_hole_submission',{p_friendly_game_id:game.dbId,p_member_name:login.name,p_member_pin:login.pin,p_hole_no:hole,p_scores:scores});
        if(r.error)throw r.error;if(r.data?.error)throw new Error(r.data.error);
      }catch(e){
        const networkFailure=e instanceof TypeError||/failed to fetch|network|offline|load failed/i.test(String(e?.message||e));
        if(!networkFailure)throw e;
        if(!queueOfflineSubmission(game,login,hole,scores))throw new Error('Connection failed and scores could not be saved on this device.');
        savedOffline=true;
      }
    }
    delete unsavedDrafts[hole];
    document.querySelectorAll('.friendly-hole-score').forEach(function(input){delete input.dataset.manualEdit;});

    if(savedOffline){
      if(hole<18){
        game.currentHole=hole+1;
        if(typeof saveFriendlyState==='function')saveFriendlyState();
        originalRender();
        setTimeout(function(){syncScoreCards();syncLeaderboard();syncHoleGrid();ensureAgreement();},50);
      }else{
        originalRender();syncScoreCards();syncLeaderboard();syncHoleGrid();ensureAgreement();
      }
      if(typeof toast==='function')toast('Saved on this device. It will synchronise when the connection returns. Score agreement is pending until then.');
      return;
    }

    await refreshStatus();
    const afterSave=holeStatus(game,hole);
    if(afterSave.conflicts.length){
      originalRender();
      setTimeout(function(){
        syncScoreCards();syncLeaderboard();syncHoleGrid();ensureAgreement();
        const conflictPlayer=afterSave.conflicts[0]?.player;
        if(conflictPlayer){
          const cards=[...document.querySelectorAll('.cs-score-card')];
          const card=cards.find(function(card){
            const title=card.querySelector('h3,h4,.player-name,b');
            return title && title.textContent.trim().includes(conflictPlayer);
          });
          if(card)card.scrollIntoView({behavior:'smooth',block:'center'});
        }
      },100);
      if(typeof toast==='function')toast('Score discrepancy — this hole must be agreed before you can continue.');
      return;
    }

    if(hole<18){
      game.currentHole=hole+1;
      if(typeof saveFriendlyState==='function')saveFriendlyState();
      originalRender();
      setTimeout(()=>{syncScoreCards();syncLeaderboard();syncHoleGrid();ensureAgreement();},50);
    }else{
      originalRender();
      syncScoreCards();syncLeaderboard();syncHoleGrid();ensureAgreement();

      setTimeout(function(){
        const latest=holeStatus(game,18);
        if(latest.conflicts.length){
          const conflictPlayer=latest.conflicts[0]?.player;
          if(conflictPlayer){
            const cards=[...document.querySelectorAll('.cs-score-card')];
            const card=cards.find(function(card){
              const title=card.querySelector('h3,h4,.player-name,b');
              return title && title.textContent.trim().includes(conflictPlayer);
            });
            if(card)card.scrollIntoView({behavior:'smooth',block:'center'});
          }
          return;
        }

        const completion=roundCompletion(game);
        const final=document.getElementById('friendlyFinaliseBtn');
        if(completion.complete && final && final.style.display!=='none'){
          final.scrollIntoView({behavior:'smooth',block:'center'});
        }else{
          const agreement=document.getElementById('friendlyAgreementCard');
          if(agreement)agreement.scrollIntoView({behavior:'smooth',block:'center'});
        }
      },150);
    }
  }

  window.saveFriendlyScore=async function(){
    const b=document.getElementById('friendlySaveAllBtn');if(b)b.disabled=true;
    try{await saveMulti();if(typeof toast==='function')toast('Scores saved');}
    catch(e){console.error(e);if(typeof toast==='function')toast(e.message||'Could not save scores');}
    finally{if(b)b.disabled=false;}
  };

  window.nlgsFinaliseFriendlyRound=async function(){
    if(finalising)return;
    finalising=true;
    try{
      const game=round();
      await refreshStatus();

      if(String(multiStatus?.game_status||'').toLowerCase()==='complete'){
        lockFinalisedRound();
        if(typeof toast==='function')toast('This round has already been finalised. Scores are locked.');
        return;
      }

      const completion=roundCompletion(game);
      if(!completion.complete){
        if(typeof toast==='function')toast('Round cannot be finalised until every active scorer has completed all 18 holes and all scores agree.');
        ensureAgreement();
        return;
      }

      for(let h=1;h<=18;h++){
        if(!holeStatus(game,h).agreed){
          if(typeof toast==='function')toast('Round cannot be finalised until all active scorers agree every hole.');
          return;
        }
      }

      game.scores={};
      game.players.forEach(function(player,index){
        game.scores[player]={};
        for(let h=1;h<=18;h++){
          const v=agreedScore(game,index,h);
          if(v===null)throw new Error('A final agreed score could not be established.');
          game.scores[player][h]=v;
        }
      });

      if(typeof saveFriendlyState==='function')saveFriendlyState();
      if(typeof saveFriendlyToDatabase==='function')await saveFriendlyToDatabase();

      if(!game.dbId)throw new Error('Friendly game database record not found.');
      const lock=await sb.rpc('complete_friendly_game',{p_id:game.dbId});
      if(lock.error)throw lock.error;
      if(!Array.isArray(lock.data)||!lock.data.length)throw new Error('The round could not be finalised on the server.');

      multiStatus=multiStatus||{};
      multiStatus.game_status='complete';
      lockFinalisedRound();
      ensureAgreement();

      if(typeof finishFriendlyRound==='function')finishFriendlyRound();
    }catch(e){
      console.error(e);
      if(typeof toast==='function')toast(e.message||'Could not finalise the round');
    }finally{
      finalising=false;
    }
  };

  const originalRender=window.renderFriendlyScore;
  window.renderFriendlyScore=function(){
    if(typeof originalRender==='function')originalRender();
    setTimeout(()=>{syncScoreCards();syncLeaderboard();syncHoleGrid();ensureAgreement();},30);
  };

  setTimeout(async function(){try{await resolveExactScorer();await refreshStatus();syncScoreCards();}catch(e){console.warn('Friendly test:',e);}},1200);
  setInterval(async function(){try{if(round()?.dbId)await refreshStatus();}catch(e){}},2000);
})();

(function(){
    async function ensureFriendlyDbId(){
    try{
      const game=typeof getFriendlyRound==='function'
        ?getFriendlyRound()
        :(typeof friendlyRound!=='undefined'?friendlyRound:null);

      if(!game)return null;
      if(game.dbId)return game.dbId;

      // First recover an existing database game from the local fixture.
      let fixture=null;
      try{
        fixture=JSON.parse(
          localStorage.getItem('nlgsFriendlyFixture')||'null'
        );
      }catch(e){}

      if(fixture?.id){
        game.dbId=fixture.id;
        localStorage.setItem(
          'nlgsFriendlyRound',
          JSON.stringify(game)
        );
        return game.dbId;
      }

      // If the local database ID was lost, find the EXISTING
      // Friendly Game instead of creating a duplicate.
      // This supports 2, 3 and 4 player games.
            if(
        game.date &&
        game.courseId &&
        Array.isArray(game.players) &&
        game.players.length
      ){
        try{
          const c=window.nlgsLoginCredentials||{};

const r=await sb.rpc(
  'find_friendly_game_secure',
  {
    p_game_date:game.date,
    p_course_id:game.courseId,
    p_players:game.players,
    p_member_name:c.name,
    p_member_pin:c.pin
  }
);

          if(!r.error && Array.isArray(r.data) && r.data.length){
            const match=r.data[0];

            if(match?.id){
              game.dbId=match.id;

              localStorage.setItem(
                'nlgsFriendlyRound',
                JSON.stringify(game)
              );

              localStorage.setItem(
                'nlgsFriendlyFixture',
                JSON.stringify({
                  id:match.id,
                  date:game.date,
                  course:game.course,
                  format:game.format,
                  players:game.players,
                  tee:game.tee
                })
              );

              return game.dbId;
            }
          }
        }catch(e){
          console.warn(
            'Could not recover existing Friendly Game database id',
            e
          );
        }
      }

      // Only create a new database record if no existing
      // Friendly Game could be found.
      if(
        !game.courseId ||
        !game.date ||
        !Array.isArray(game.players) ||
        game.players.length<1 ||
        game.players.length>4
      ){
        return null;
      }

      const payload={
        date:game.date,
        courseId:game.courseId,
        teeId:game.teeId||null,
        course:game.course,
        tee:game.tee||'Yellow',
        format:game.format||'Stableford',
        allowance:(()=>{
          const a=game.allowance;
          const n=parseFloat(
            String(a??95).replace('%','').trim()
          );
          return Number.isFinite(n)?n:95;
        })(),
        courseRating:Number(game.courseRating),
        slope:Number(game.slope),
        par:Number(game.par),
        players:game.players||[],
        playerData:game.playerData||[],
        holeData:game.holeData||[],
        scores:game.scores||{},
        include3s5s:!!game.include3s5s,
        status:game.date===friendlyToday()
          ?'in_progress'
          :'scheduled',
        createdBy:(
          typeof credentials==='function'
            ?(credentials().name||'')
            :''
        )
      };

      const c=window.nlgsLoginCredentials||{};

const r=await sb.rpc(
  'create_friendly_game_secure',
  {
    p_game:payload,
    p_member_name:c.name,
    p_member_pin:c.pin
  }
);

      if(r.error)throw r.error;

      const id=Array.isArray(r.data)
        ?(r.data[0]?.id||r.data[0])
        :r.data;

      if(!id)
        throw new Error(
          'Could not create the Friendly game database record.'
        );

      game.dbId=id;

      localStorage.setItem(
        'nlgsFriendlyRound',
        JSON.stringify(game)
      );

      localStorage.setItem(
        'nlgsFriendlyFixture',
        JSON.stringify({
          id:id,
          date:game.date,
          course:game.course,
          format:game.format,
          players:game.players,
          tee:game.tee
        })
      );

      return id;

    }catch(e){
      console.error(
        'Could not prepare Friendly Game database record',
        e
      );
      return null;
    }
  }

  window.NLGSensureFriendlyDbId=ensureFriendlyDbId;

  const previousSaveFriendlyScore=window.saveFriendlyScore;
  window.saveFriendlyScore=async function(){
    const id=await ensureFriendlyDbId();
    if(!id){
      if(typeof toast==='function')toast('Friendly game database record could not be prepared.');
      return;
    }
    return previousSaveFriendlyScore();
  };

  setTimeout(async function(){
    const game=typeof getFriendlyRound==='function'?getFriendlyRound():(typeof friendlyRound!=='undefined'?friendlyRound:null);
    if(game && !game.dbId) await ensureFriendlyDbId();
  },800);
})();
