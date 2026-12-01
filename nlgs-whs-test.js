/*
 * NLGS WHS TEST — Gary Gudgeon only
 * READ-ONLY: no database writes and no live handicap updates.
 * Requires official Low Handicap Index and Handicap Index at each round
 * because those historical values are not present in the stored round data.
 */
(function () {
  'use strict';

  const GARY_ID = 'e419e8f5-d122-4030-88dd-53b0de6edd40';
  let started = false, loading = false;
  let testRounds = [], roundHandicaps = [], lowHandicapIndex = '';

  function getMember() {
    try { return JSON.parse(sessionStorage.getItem('nlgsMember') || 'null'); }
    catch (e) { return null; }
  }
  function show(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }
  function roundTenth(value) {
    return Math.round((value + Number.EPSILON) * 10) / 10;
  }

  function addPanel() {
    if (document.getElementById('nlgsWHSReadOnlyTest')) return;
    const tracker = document.getElementById('handicapTracker');
    if (!tracker) return;

    const panel = document.createElement('div');
    panel.id = 'nlgsWHSReadOnlyTest';
    panel.className = 'card';
    panel.innerHTML = `
      <div class="label">WHS HANDICAP TEST — READ ONLY</div>
      <div class="small" style="margin-top:8px;line-height:1.5">
        Gary Gudgeon only. Test calculations only; nothing is written to Supabase
        or published as a live handicap.
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px">
        <div><div class="small">Rounds retrieved</div><b id="nlgsWHSTestCount">—</b></div>
        <div><div class="small">Original best 8 average</div><b id="nlgsWHSTestAverage">—</b></div>
      </div>
      <div style="margin-top:14px;padding:12px;border:1px solid var(--line);border-radius:10px">
        <label for="nlgsWHSLowInput" class="small">OFFICIAL 365-DAY LOW HANDICAP INDEX</label>
        <input id="nlgsWHSLowInput" type="number" min="-10" max="54" step="0.1"
          placeholder="Enter Low Handicap Index" style="width:100%;margin-top:6px">
        <div class="small" style="margin-top:5px">
          Enter the Low Handicap Index shown in England Golf for the date of Gary's latest round.
        </div>
      </div>
      <div style="margin-top:14px">
        <div class="small">Best 8 average after exceptional score adjustments</div>
        <b id="nlgsWHSAdjustedAverage" style="font-size:22px">—</b>
      </div>
      <div style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div><div class="small">Exceptional scores</div><b id="nlgsWHSExceptional">—</b></div>
        <div><div class="small">Total ESR reduction</div><b id="nlgsWHSESR">—</b></div>
        <div><div class="small">After soft cap</div><b id="nlgsWHSSoft">—</b></div>
        <div><div class="small">After hard cap</div><b id="nlgsWHSHard">—</b></div>
      </div>
      <div style="margin-top:14px;padding:12px;border:1px solid var(--line);border-radius:10px">
        <div class="small">FINAL WHS TEST INDEX</div>
        <b id="nlgsWHSFinal" style="font-size:28px">Awaiting historical inputs</b>
      </div>
      <div class="small" style="margin-top:14px;line-height:1.5">
        Enter the Handicap Index in force when each round was played.
        A score 7.0–9.9 below that index triggers −1.0; 10.0 or more below
        triggers −2.0. Each reduction is applied to the most recent 20 scores
        existing at that point, including the exceptional score.
      </div>
      <div id="nlgsWHSTestStatus" class="small" style="margin-top:12px">
        Waiting for member login
      </div>
      <div id="nlgsWHSTestRounds" style="margin-top:12px;max-height:460px;overflow:auto"></div>
      <button class="btn secondary" id="nlgsWHSTestRefresh" style="margin-top:12px">
        REFRESH TEST DATA
      </button>`;
    tracker.appendChild(panel);

    panel.querySelector('#nlgsWHSTestRefresh').addEventListener('click', runTest);
    panel.querySelector('#nlgsWHSLowInput').addEventListener('input', function () {
      lowHandicapIndex = this.value;
      calculateAndDisplay();
    });
    panel.querySelector('#nlgsWHSTestRounds').addEventListener('input', function (event) {
      const input = event.target.closest('[data-round-index]');
      if (!input) return;
      roundHandicaps[Number(input.dataset.roundIndex)] = input.value;
      calculateAndDisplay();
    });
  }

  function displayRounds(rounds) {
    const el = document.getElementById('nlgsWHSTestRounds');
    if (!el) return;
    const courses = {
      '2026-07-26': 'Rookery Park', '2026-08-04': 'Royal Cromer',
      '2026-08-06': 'Swaffham', '2026-08-12': 'Royal Cromer',
      '2026-08-25': 'Royal Cromer', '2026-09-02': 'Royal Cromer',
      '2026-09-03': 'Royal Cromer', '2026-09-08': 'Royal Cromer',
      '2026-09-14': 'Barnham Broom', '2026-09-18': 'Woodhall Spa',
      '2026-09-24': 'Royal Cromer', '2026-09-27': 'Royal Cromer',
      '2026-10-15': 'Royal Cromer', '2026-10-16': 'Royal Norwich',
      '2026-10-27': 'Felixstowe Ferry', '2026-11-04': 'Royal Cromer',
      '2026-12-01': 'Royal Cromer'
    };
    el.innerHTML = rounds.map(function (round, index) {
      const date = new Date(round.date + 'T12:00:00');
      const dateText = isNaN(date.getTime()) ? round.date : date.toLocaleDateString('en-GB');
      const course = courses[round.date] || 'Course not matched';
      const hcp = roundHandicaps[index] == null ? '' : roundHandicaps[index];
      return `
        <div style="padding:10px 0;border-bottom:1px solid var(--line)">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
            <div><b>${index + 1}. ${course}</b><div class="small">${dateText}</div></div>
            <b>${round.diff.toFixed(1)}</b>
          </div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:7px">
            <label class="small" style="flex:1">HI when round played</label>
            <input type="number" min="-10" max="54" step="0.1"
              data-round-index="${index}" value="${hcp}" placeholder="Enter HI" style="width:115px">
            <b id="nlgsWHSESR${index}" class="small" style="min-width:65px;text-align:right">—</b>
          </div>
        </div>`;
    }).join('');
  }

  function averageBestEight(rounds) {
    const values = rounds.map(r => r.adjustedDiff).sort((a, b) => a - b).slice(0, 8);
    if (values.length < 8) return NaN;
    return values.reduce((sum, value) => sum + value, 0) / 8;
  }

  function calculateAndDisplay() {
    if (!testRounds.length) return;
    const adjusted = testRounds.map(r => ({
      date: r.date, diff: r.diff, adjustedDiff: r.diff, esr: 0
    }));
    const exceptional = [];

    // Rule 5.9: apply each reduction to the 20 most recent scores
    // in the record at the time that exceptional score was posted.
    adjusted.forEach(function (round, index) {
      const rawHI = roundHandicaps[index];
      if (rawHI === '' || rawHI == null) return;
      const hi = Number(rawHI);
      if (!Number.isFinite(hi)) return;
      const betterBy = hi - round.diff;
      const reduction = betterBy >= 10 ? 2 : (betterBy >= 7 ? 1 : 0);
      if (!reduction) return;

      exceptional.push({ index, reduction });
      for (let i = Math.max(0, index - 19); i <= index; i++) {
        adjusted[i].adjustedDiff -= reduction;
        adjusted[i].esr += reduction;
      }
    });

    adjusted.forEach(function (round, index) {
      const badge = document.getElementById('nlgsWHSESR' + index);
      if (badge) badge.textContent = round.esr ? 'ESR −' + round.esr.toFixed(1) : 'No ESR';
    });

    const adjustedAverage = averageBestEight(adjusted);
    show('nlgsWHSAdjustedAverage',
      Number.isFinite(adjustedAverage) ? roundTenth(adjustedAverage).toFixed(1) : 'Need 20 rounds');
    show('nlgsWHSExceptional', String(exceptional.length));
    show('nlgsWHSESR', exceptional.reduce((sum, e) => sum + e.reduction, 0).toFixed(1));

    const low = Number(lowHandicapIndex);
    if (lowHandicapIndex === '' || !Number.isFinite(low) || !Number.isFinite(adjustedAverage)) {
      show('nlgsWHSSoft', 'Awaiting inputs');
      show('nlgsWHSHard', 'Awaiting inputs');
      show('nlgsWHSFinal', 'Awaiting historical inputs');
      return;
    }

    // Rule 5.8: unrestricted first 3.0 above Low HI; half of further
    // increase is applied; hard ceiling is Low HI + 5.0.
    const calculatedHI = roundTenth(adjustedAverage);
    const increase = calculatedHI - low;
    const afterSoft = increase > 3 ? low + 3 + ((increase - 3) * 0.5) : calculatedHI;
    const finalHI = roundTenth(Math.min(afterSoft, low + 5));
    show('nlgsWHSSoft', roundTenth(afterSoft).toFixed(1));
    show('nlgsWHSHard', finalHI.toFixed(1));
    show('nlgsWHSFinal', finalHI.toFixed(1));

    const allHIEntered = roundHandicaps.length === testRounds.length &&
      roundHandicaps.every(v => v !== '' && Number.isFinite(Number(v)));
    show('nlgsWHSTestStatus', allHIEntered
      ? 'All historical HI inputs entered. Read-only calculation complete.'
      : 'Partial exceptional-score check: enter the HI for every round to verify ESR fully.');
  }

  async function runTest() {
    if (loading) return;
    const member = getMember();
    if (!member || String(member.id || member.member_id || '') !== GARY_ID) {
      show('nlgsWHSTestStatus', 'Gary Gudgeon login required');
      return;
    }
    const credentials = window.nlgsLoginCredentials || {};
    if (!credentials.name || !credentials.pin ||
        typeof sb === 'undefined' || !sb || typeof sb.rpc !== 'function') {
      show('nlgsWHSTestStatus', 'Waiting for secure login and Supabase connection');
      return;
    }

    loading = true;
    show('nlgsWHSTestStatus', 'Reading central history…');
    try {
      const response = await sb.rpc('get_nlgs_handicap_history_secure', {
        p_member_name: credentials.name, p_member_pin: credentials.pin
      });
      if (response.error) throw response.error;
      let data = response.data;
      if (typeof data === 'string') data = JSON.parse(data);
      if (!Array.isArray(data)) throw new Error('Unexpected history response');

      const rounds = data.map(item => ({
        date: String(item.date || '').slice(0, 10), diff: Number(item.diff)
      })).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(r.diff))
        .sort((a, b) => a.date.localeCompare(b.date));

      const latest20 = rounds.slice(-20);
      if (latest20.length !== 20) throw new Error('Expected 20 verified rounds; received ' + latest20.length);

      const oldKey = testRounds.map(r => r.date + '|' + r.diff).join('~');
      const newKey = latest20.map(r => r.date + '|' + r.diff).join('~');
      if (oldKey !== newKey || roundHandicaps.length !== 20) roundHandicaps = new Array(20).fill('');
      testRounds = latest20;

      const best8 = latest20.map(r => r.diff).sort((a, b) => a - b).slice(0, 8);
      const average = best8.reduce((sum, value) => sum + value, 0) / 8;
      show('nlgsWHSTestCount', String(rounds.length));
      show('nlgsWHSTestAverage', average.toFixed(1));
      displayRounds(latest20);
      calculateAndDisplay();
      show('nlgsWHSTestStatus', '20 verified rounds loaded. Enter historical HI values to complete WHS checks.');
    } catch (error) {
      console.warn('NLGS WHS read-only test:', error);
      show('nlgsWHSTestStatus', 'Test could not complete: ' + String(error.message || error));
    } finally {
      loading = false;
    }
  }

  function install() {
    let attempts = 0;
    const timer = setInterval(function () {
      attempts++;
      if (!document.getElementById('handicapTracker')) {
        if (attempts >= 60) clearInterval(timer);
        return;
      }
      addPanel();
      if (document.getElementById('nlgsWHSReadOnlyTest')) {
        clearInterval(timer);
        if (!started) { started = true; runTest(); }
      }
    }, 500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true });
  } else {
    install();
  }
})();
