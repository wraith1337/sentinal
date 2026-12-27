/* =============================================================================
   SENTINAL — risk engine
   A deterministic, explainable scoring model. Every contribution is returned
   so the interface can show exactly why a report scored what it scored.
   Nothing here is random: the same inputs always give the same score.
   ============================================================================= */

const Risk = (function () {
  const BANDS = [
    { id: 'low', label: 'Low', max: 34 },
    { id: 'moderate', label: 'Moderate', max: 59 },
    { id: 'high', label: 'High', max: 79 },
    { id: 'critical', label: 'Critical', max: 100 }
  ];

  const SLA = { low: 120, moderate: 48, high: 12, critical: 4 };

  const TEXT_SIGNALS = [
    { key: 'immediate', weight: 8, words: ['live wire', 'live cable', 'sparking', 'sparks', 'gas leak', 'gas smell', 'collapsed', 'collapsing', 'caved in', 'cave-in', 'on fire', 'smoke', 'burning', 'exposed wire', 'electrocution', 'sinkhole'], why: 'wording describes an active, immediate danger' },
    { key: 'vulnerable', weight: 5, words: ['school', 'children', 'kids', 'hospital', 'clinic', 'elderly', 'blind', 'wheelchair', 'stroller', 'playground', 'bus stop', 'crossing'], why: 'wording places vulnerable people nearby' },
    { key: 'chronic', weight: 4, words: ['again', 'since weeks', 'for weeks', 'for months', 'months', 'repeatedly', 'third time', 'keeps happening', 'still not fixed'], why: 'wording suggests a repeat or long-running fault' },
    { key: 'exposure', weight: 3, words: ['footpath', 'pavement', 'pedestrian', 'market', 'main road', 'junction', 'underpass', 'overpass', 'night'], why: 'wording describes heavy public exposure' }
  ];

  function bandFor(score) {
    for (let i = 0; i < BANDS.length; i++) if (score <= BANDS[i].max) return BANDS[i].id;
    return 'critical';
  }

  function bandLabel(id) {
    const b = BANDS.find(function (x) { return x.id === id; });
    return b ? b.label : id;
  }

  /**
   * @param {Object} input
   *  category, severity (1-5), description, at (Date|string), vision (metrics|null), nearby (count)
   * @returns {{score:number, band:string, factors:Array, slaHours:number, department:string, actions:string[]}}
   */
  function score(input) {
    const cat = CFG.categories.find(function (c) { return c.id === input.category; }) || CFG.categories[CFG.categories.length - 1];
    const severity = Math.max(1, Math.min(5, Number(input.severity) || 3));
    const at = input.at ? new Date(input.at) : new Date();
    const factors = [];

    factors.push({ name: 'Category baseline', delta: cat.weight, why: cat.label + ' carries a base weight of ' + cat.weight + '.' });

    const sevDelta = (severity - 3) * 7;
    factors.push({
      name: 'Reported severity',
      delta: sevDelta,
      why: 'Severity ' + severity + ' of 5 moves the score by ' + (sevDelta >= 0 ? '+' : '') + sevDelta + '.'
    });

    const hour = at.getHours();
    const nightSensitive = ['lighting', 'road', 'safety'].indexOf(cat.id) >= 0;
    if (nightSensitive && (hour >= 20 || hour < 6)) {
      factors.push({ name: 'Time of report', delta: 6, why: 'Reported at ' + String(hour).padStart(2, '0') + ':00, when this category is harder to see and avoid.' });
    }

    const text = String(input.description || '').toLowerCase();
    let textTotal = 0;
    TEXT_SIGNALS.forEach(function (sig) {
      const hits = sig.words.filter(function (w) { return text.indexOf(w) >= 0; });
      if (!hits.length) return;
      const add = Math.min(sig.weight, 12 - textTotal);
      if (add <= 0) return;
      textTotal += add;
      factors.push({ name: 'Language signal', delta: add, why: 'The ' + sig.why + ' ("' + hits[0] + '").' });
    });

    const nearby = Math.max(0, Number(input.nearby) || 0);
    if (nearby > 0) {
      const clusterDelta = Math.min(10, nearby * 3);
      factors.push({
        name: 'Cluster density',
        delta: clusterDelta,
        why: nearby + ' other report' + (nearby === 1 ? '' : 's') + ' within 400 m in the last 30 days.'
      });
    }

    const v = input.vision;
    if (v) {
      if (v.dark && nightSensitive) {
        factors.push({ name: 'Photo analysis', delta: 5, why: 'The attached photo is dark (average luminance ' + v.meanLum + '/255), consistent with a low-visibility site.' });
      }
      if (v.lowContrast) {
        factors.push({ name: 'Photo analysis', delta: 2, why: 'Low contrast in the photo (spread ' + v.contrast + ') makes the hazard hard to pick out from its surroundings.' });
      }
      if (v.busyScene) {
        factors.push({ name: 'Photo analysis', delta: 2, why: 'High edge density (' + v.edgeDensity + ') suggests a cluttered, busy scene around the hazard.' });
      }
    }

    let total = factors.reduce(function (a, f) { return a + f.delta; }, 0);
    total = Math.max(5, Math.min(100, Math.round(total)));
    const band = bandFor(total);

    return {
      score: total,
      band: band,
      factors: factors,
      slaHours: SLA[band],
      department: cat.dept,
      actions: actionsFor(cat.id, band)
    };
  }

  function actionsFor(category, band) {
    const base = {
      road: ['Barricade or cone the defect if it is in a live traffic lane.', 'Log the exact chainage or nearest landmark for the repair crew.'],
      lighting: ['Ask for a temporary light tower if the stretch is used after dark.', 'Note the pole numbers that are out.'],
      drainage: ['Clear the immediate grate if it is safe to do so by hand.', 'Photograph the water level for the drainage crew.'],
      waste: ['Request a same-week clearance and a second bin if the site is a repeat.'],
      structural: ['Keep the footpath clear with a temporary barrier.', 'Get a structural inspection before the area is reopened.'],
      fire: ['Stop using ignition sources near the site.', 'Notify the fire liaison desk the same day.'],
      electrical: ['Treat the conductor as live and keep the public 3 m clear.', 'Ask the electrical crew to isolate the feeder before touching anything.'],
      safety: ['Add a temporary barrier or signage until the fix lands.'],
      other: ['Route to general works for an inspection.']
    };
    const urgent = {
      low: 'Standard queue — schedule within the SLA.',
      moderate: 'Schedule within the SLA and confirm the fix with a follow-up photo.',
      high: 'Prioritise: the site should be visited today.',
      critical: 'Treat as an urgent hazard: protect the site now, then repair.'
    };
    return [urgent[band]].concat(base[category] || base.other);
  }

  /** Plain-language explanation used by the report page and PIP. */
  function explain(result) {
    const top = result.factors.slice().sort(function (a, b) { return b.delta - a.delta; }).slice(0, 3);
    return 'Score ' + result.score + '/100 (' + bandLabel(result.band) + '). Largest contributions: ' +
      top.map(function (f) { return f.name.toLowerCase() + ' ' + (f.delta >= 0 ? '+' : '') + f.delta; }).join(', ') +
      '. Target response: within ' + result.slaHours + ' hours, routed to ' + result.department + '.';
  }

  function modelSummary() {
    return [
      'Category baseline: each hazard category starts from a fixed weight (road 58, lighting 44, drainage 52, waste 30, structural 70, fire 78, electrical 74, public safety 56, other 34).',
      'Severity: the reporter severity 1-5 moves the score by (severity - 3) x 7, so 5 adds 14 and 1 subtracts 14.',
      'Time: a report filed between 20:00 and 06:00 adds 6 for lighting, road and public-safety categories.',
      'Language: the description is scanned for immediate-danger, vulnerable-people, repeat-fault and public-exposure wording, capped at +12 in total.',
      'Cluster density: each other report within 400 m in the last 30 days adds 3, capped at +10.',
      'Photo analysis: a dark photo adds 5 for low-visibility categories, low contrast adds 2, a busy scene adds 2.',
      'The total is clamped to 5-100. Bands: Low 0-34, Moderate 35-59, High 60-79, Critical 80-100.',
      'SLA: Low 120 h, Moderate 48 h, High 12 h, Critical 4 h.'
    ].join(' ');
  }

  return { score: score, explain: explain, bandFor: bandFor, bandLabel: bandLabel, modelSummary: modelSummary, SLA: SLA, BANDS: BANDS };
})();

window.Risk = Risk;
