
/*
 * NLGS WHS TEST — Gary Gudgeon only
 *
 * READ-ONLY TEST:
 * - Reads Gary's central handicap history from Supabase.
 * - Orders the returned rounds by date.
 * - Displays the latest 20 rounds and best 8 average.
 * - Does not save or change any database records.
 * - Does not publish or change any handicap.
 *
 * The Low Handicap Index and WHS caps will be added
 * after the 365-day Low Handicap Index is verified.
 */

(function () {
  'use strict';

  const GARY_ID = 'e419e8f5-d122-4030-88dd-53b0de6edd40';

  let started = false;
  let loading = false;

  function getMember() {
    try {
      return JSON.parse(sessionStorage.getItem('nlgsMember') || 'null');
    } catch (e) {
      return null;
    }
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
        Gary Gudgeon only. This test does not change or publish
        any handicap or score records.
      </div>

      <div style="margin-top:14px">
        <div class="small">Central rounds retrieved</div>
        <div id="nlgsWHSTestCount"
             style="font-size:22px;font-weight:bold">—</div>
      </div>

      <div style="margin-top:12px">
        <div class="small">Best 8 of latest 20 average</div>
        <div id="nlgsWHSTestAverage"
             style="font-size:26px;font-weight:bold">—</div>
      </div>

      <div style="margin-top:12px">
        <div class="small">365-day Low Handicap Index</div>
        <b id="nlgsWHSTestLow">Awaiting verification</b>
      </div>

      <div style="margin-top:12px">
        <div class="small">WHS test status</div>
        <div id="nlgsWHSTestStatus">Waiting for member login</div>
      </div>

      <div id="nlgsWHSTestRounds"
           style="margin-top:12px;max-height:300px;overflow:auto">
      </div>

      <div class="small" style="margin-top:12px;line-height:1.5">
        This is not yet a final WHS Handicap Index. The Low
        Handicap Index, caps and any applicable adjustments
        must be verified before a final figure can be calculated.
      </div>

      <button class="btn secondary"
              id="nlgsWHSTestRefresh"
              style="margin-top:12px">
        REFRESH TEST
      </button>
    `;

    tracker.appendChild(panel);

    document.getElementById('nlgsWHSTestRefresh')
      .addEventListener('click', runTest);
  }

  function show(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  
  function displayRounds(rounds) {
    const el = document.getElementById('nlgsWHSTestRounds');
    if (!el) return;

    const courses = {
      '2026-07-26': 'Rookery Park',
      '2026-08-04': 'Royal Cromer',
      '2026-08-06': 'Swaffham',
      '2026-08-12': 'Royal Cromer',
      '2026-08-25': 'Royal Cromer',
      '2026-09-02': 'Royal Cromer',
      '2026-09-03': 'Royal Cromer',
      '2026-09-08': 'Royal Cromer',
      '2026-09-14': 'Barnham Broom',
      '2026-09-18': 'Woodhall Spa',
      '2026-09-24': 'Royal Cromer',
      '2026-09-27': 'Royal Cromer',
      '2026-10-15': 'Royal Cromer',
      '2026-10-16': 'Royal Norwich',
      '2026-10-27': 'Felixstowe Ferry',
      '2026-11-04': 'Royal Cromer',
      '2026-12-01': 'Royal Cromer'
    };

    el.innerHTML = rounds.map(function (round, index) {
      const date = new Date(round.date + 'T12:00:00');
      const dateText = isNaN(date.getTime())
        ? round.date
        : date.toLocaleDateString('en-GB');

      const course = courses[round.date] || 'Course not matched';

      return `
        <div style="display:flex;justify-content:space-between;
                    align-items:center;gap:10px;
                    padding:9px 0;border-bottom:1px solid var(--line)">
          <div>
            <b>${index + 1}. ${course}</b>
            <div class="small">${dateText}</div>
          </div>
          <b>${round.diff.toFixed(1)}</b>
        </div>
      `;
    }).join('');
  }


  async function runTest() {
    if (loading) return;

    const member = getMember();

    if (!member ||
        String(member.id || member.member_id || '') !== GARY_ID) {
      show('nlgsWHSTestStatus', 'Gary Gudgeon login required');
      return;
    }

    const credentials = window.nlgsLoginCredentials || {};

    if (!credentials.name || !credentials.pin ||
        typeof sb === 'undefined' || !sb ||
        typeof sb.rpc !== 'function') {
      show('nlgsWHSTestStatus',
        'Waiting for secure login and Supabase connection');
      return;
    }

    loading = true;
    show('nlgsWHSTestStatus', 'Reading central history…');

    try {
      const response = await sb.rpc(
        'get_nlgs_handicap_history_secure',
        {
          p_member_name: credentials.name,
          p_member_pin: credentials.pin
        }
      );

      if (response.error) throw response.error;

      let data = response.data;

      if (typeof data === 'string') {
        data = JSON.parse(data);
      }

      if (!Array.isArray(data)) {
        throw new Error('Unexpected history response');
      }

      const rounds = data.map(function (item) {
        return {
          date: String(item.date || '').slice(0, 10),
          diff: Number(item.diff)
        };
      }).filter(function (round) {
        return /^\d{4}-\d{2}-\d{2}$/.test(round.date) &&
          Number.isFinite(round.diff);
      });

      rounds.sort(function (a, b) {
        return a.date.localeCompare(b.date);
      });

      const latest20 = rounds.slice(-20);

      if (latest20.length !== 20) {
        throw new Error(
          'Expected 20 verified rounds; received ' + latest20.length
        );
      }

      const best8 = latest20
        .map(function (round) { return round.diff; })
        .sort(function (a, b) { return a - b; })
        .slice(0, 8);

      const average = best8.reduce(function (total, value) {
        return total + value;
      }, 0) / 8;

      show('nlgsWHSTestCount', String(rounds.length));
      show('nlgsWHSTestAverage', average.toFixed(1));
      show('nlgsWHSTestLow', 'Awaiting England Golf verification');

      displayRounds(latest20);

      show(
        'nlgsWHSTestStatus',
        'Read-only test successful. No records changed.'
      );

    } catch (error) {
      console.warn('NLGS WHS read-only test:', error);
      show(
        'nlgsWHSTestStatus',
        'Test could not complete: ' +
          String(error.message || error)
      );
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
        if (!started) {
          started = true;
          runTest();
        }
      }
    }, 500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true });
  } else {
    install();
  }

})();
