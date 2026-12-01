
/* NLGS Handicap History Sync — occurrence-aware merge
   Preserves genuinely separate rounds even when date and differential match.
   When local and server histories overlap, keeps the larger occurrence count
   for each date/differential rather than collapsing all identical rounds.
*/
(function () {
  'use strict';

  const KEY = 'nlgsHandicapTrackerV3';
  let syncing = false;

  function getMember() {
    try {
      return JSON.parse(sessionStorage.getItem('nlgsMember') || 'null');
    } catch (e) {
      return null;
    }
  }

  function getMemberId(member) {
    return String(member && (member.id || member.member_id) || '').trim();
  }

  function getAll() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function normaliseRound(round) {
    if (typeof round === 'number') {
      return { diff: round, source: 'manual' };
    }
    if (!round || !Number.isFinite(Number(round.diff))) return null;

    const result = Object.assign({}, round, { diff: Number(round.diff) });
    if (result.date) {
      const dateText = String(result.date);
      result.date = dateText.length === 10
        ? dateText + 'T12:00:00'
        : dateText;
    }
    return result;
  }

  function roundKey(round) {
    const date = String(round.date || '').slice(0, 10);
    const diff = Number(round.diff).toFixed(1);
    const source = String(round.source || 'manual');

    if (source === 'competition') {
      const id = round.competitionId || round.competition_id ||
        round.roundId || round.round_id;
      if (id) return 'competition:' + id;
    }

    if (source === 'friendly') {
      const id = round.friendlyGameId || round.game_id ||
        round.friendly_game_id;
      if (id) return 'friendly:' + id;
    }

    if (date) return 'date-diff:' + date + ':' + diff;
    return 'no-date:' + source + ':' + diff;
  }

  function normaliseList(list) {
    return (Array.isArray(list) ? list : [])
      .map(normaliseRound)
      .filter(Boolean);
  }

  function mergeRounds(existing, serverRounds) {
    const local = normaliseList(existing);
    const server = normaliseList(serverRounds);

    const localGroups = new Map();
    const serverGroups = new Map();

    local.forEach(function (round) {
      const key = roundKey(round);
      if (!localGroups.has(key)) localGroups.set(key, []);
      localGroups.get(key).push(round);
    });

    server.forEach(function (round) {
      const key = roundKey(round);
      if (!serverGroups.has(key)) serverGroups.set(key, []);
      serverGroups.get(key).push(round);
    });

    const keys = new Set([
      ...localGroups.keys(),
      ...serverGroups.keys()
    ]);

    const merged = [];

    keys.forEach(function (key) {
      const localRows = localGroups.get(key) || [];
      const serverRows = serverGroups.get(key) || [];

      const keepCount = Math.max(
        localRows.length,
        serverRows.length
      );

      const chosen = localRows.slice(0, keepCount);

      if (chosen.length < keepCount) {
        chosen.push.apply(
          chosen,
          serverRows.slice(0, keepCount - chosen.length)
        );
      }

      chosen.forEach(function (round) {
        merged.push(round);
      });
    });

    merged.sort(function (a, b) {
      return String(a.date || '').localeCompare(
        String(b.date || '')
      );
    });

    return merged;
  }

  async function syncHistory() {
    if (syncing) return false;

    const member = getMember();
    const credentials = window.nlgsLoginCredentials || {};
    const memberId = getMemberId(member);

    if (
      !member ||
      !memberId ||
      !credentials.name ||
      !credentials.pin ||
      typeof sb === 'undefined' ||
      !sb ||
      typeof sb.rpc !== 'function'
    ) {
      return false;
    }

    syncing = true;

    try {
      const response = await sb.rpc(
        'get_nlgs_handicap_history_secure',
        {
          p_member_name: credentials.name,
          p_member_pin: credentials.pin
        }
      );

      if (response.error) {
        console.warn(
          'NLGS handicap history sync:',
          response.error
        );
        return false;
      }

      let data = response.data;

      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch (e) {
          data = null;
        }
      }

      if (!Array.isArray(data)) {
        console.warn(
          'NLGS handicap history sync: unexpected response'
        );
        return false;
      }

      const serverRounds = data.map(function (item) {
        return {
          date: item && item.date
            ? String(item.date).slice(0, 10) + 'T12:00:00'
            : '',
          diff: Number(item && item.diff),
          source: 'manual'
        };
      }).filter(function (round) {
        return round.date &&
          Number.isFinite(round.diff);
      });

      const all = getAll();

      const existing = Array.isArray(all[memberId])
        ? all[memberId]
        : [];

      const merged = mergeRounds(existing, serverRounds);

      if (JSON.stringify(existing) !== JSON.stringify(merged)) {
        all[memberId] = merged;
        localStorage.setItem(KEY, JSON.stringify(all));
      }

      if (typeof window.nlgsHcpRender === 'function') {
        window.nlgsHcpRender();
      }

      console.log(
        'NLGS: merged handicap history — ' +
        merged.length +
        ' rounds for ' +
        (member.full_name || member.name || memberId)
      );

      return true;

    } catch (error) {
      console.warn(
        'NLGS handicap history sync failed:',
        error
      );
      return false;

    } finally {
      syncing = false;
    }
  }

  function install() {
    let attempts = 0;

    const timer = setInterval(function () {
      attempts++;

      const member = getMember();
      const credentials = window.nlgsLoginCredentials || {};

      if (
        member &&
        credentials.name &&
        credentials.pin &&
        typeof sb !== 'undefined' &&
        sb &&
        typeof sb.rpc === 'function'
      ) {
        clearInterval(timer);
        syncHistory();

      } else if (attempts >= 40) {
        clearInterval(timer);
      }

    }, 500);

    document.addEventListener(
      'visibilitychange',
      function () {
        if (document.visibilityState === 'visible') {
          syncHistory();
        }
      }
    );
  }

  window.nlgsSyncHandicapHistory = syncHistory;

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      install,
      { once: true }
    );
  } else {
    install();
  }

})();
