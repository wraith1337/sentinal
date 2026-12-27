/* =============================================================================
   SENTINAL — report service
   Everything that reads or writes reports goes through here so the pages stay
   thin and the SQL lives in one place.
   ============================================================================= */

const Reports = (function () {
  function nextRef(createdIso) {
    const year = new Date(createdIso).getFullYear();
    const n = DB.scalar('SELECT COUNT(*) FROM reports') || 0;
    let candidate = n + 1;
    let ref;
    do {
      ref = 'SENT-' + year + '-' + String(candidate).padStart(4, '0');
      candidate++;
    } while (DB.scalar('SELECT COUNT(*) FROM reports WHERE ref = ?', [ref]) > 0);
    return ref;
  }

  function nearbyCount(lat, lng, atIso, radiusM, days) {
    if (lat === null || lng === null || lat === undefined || lng === undefined) return 0;
    const rows = DB.all('SELECT lat, lng, created_at FROM reports WHERE lat IS NOT NULL');
    const at = new Date(atIso || Date.now()).getTime();
    let n = 0;
    rows.forEach(function (row) {
      const t = new Date(row.created_at).getTime();
      if (t > at || at - t > (days || 30) * 86400000) return;
      if (Seed.haversine(lat, lng, row.lat, row.lng) <= (radiusM || 400)) n++;
    });
    return n;
  }

  /**
   * Create a report, score it, and write the first timeline event.
   */
  function create(input) {
    const now = new Date();
    const at = input.at ? new Date(input.at) : now;
    const nearby = nearbyCount(input.lat, input.lng, at.toISOString(), 400, 30);
    const result = Risk.score({
      category: input.category,
      severity: input.severity,
      description: input.description,
      at: at,
      vision: input.vision || null,
      nearby: nearby
    });
    const ref = nextRef(at.toISOString());
    const dueAt = new Date(at.getTime() + result.slaHours * 3600000).toISOString();
    const visionStored = input.vision ? JSON.stringify({
      meanLum: input.vision.meanLum,
      contrast: input.vision.contrast,
      edgeDensity: input.vision.edgeDensity,
      dominant: input.vision.dominant,
      dark: input.vision.dark,
      lowContrast: input.vision.lowContrast,
      busyScene: input.vision.busyScene,
      flags: input.vision.flags,
      width: input.vision.width,
      height: input.vision.height,
      kb: input.vision.kb,
      thumb: input.vision.thumb
    }) : null;

    const id = DB.insert(
      'INSERT INTO reports (ref, category, severity, description, address, lat, lng, reporter, contact, photo_name, vision, risk_score, risk_band, risk_factors, department, sla_hours, due_at, status, created_at, updated_at, resolved_at) ' +
      'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [ref, input.category, input.severity, input.description, input.address, input.lat, input.lng,
        input.reporter, input.contact || null, input.photoName || null, visionStored,
        result.score, result.band, JSON.stringify(result.factors), result.department, result.slaHours,
        dueAt, 'reported', at.toISOString(), at.toISOString(), null]
    );

    DB.run('INSERT INTO report_events (report_id, status, note, actor, created_at) VALUES (?,?,?,?,?)',
      [id, 'reported', 'Report received. Risk engine scored it ' + result.score + '/100 (' + Risk.bandLabel(result.band) + ').', input.reporter, at.toISOString()]);

    return { id: id, ref: ref, risk: result, nearby: nearby };
  }

  function get(id) {
    return DB.one('SELECT * FROM reports WHERE id = ?', [Number(id)]);
  }

  function byRef(ref) {
    return DB.one('SELECT * FROM reports WHERE ref = ?', [ref]);
  }

  function events(id) {
    return DB.all('SELECT * FROM report_events WHERE report_id = ? ORDER BY created_at ASC, id ASC', [Number(id)]);
  }

  function parse(report) {
    if (!report) return report;
    const copy = Object.assign({}, report);
    try { copy.factors = report.risk_factors ? JSON.parse(report.risk_factors) : []; } catch (e) { copy.factors = []; }
    try { copy.vision = report.vision ? JSON.parse(report.vision) : null; } catch (e) { copy.vision = null; }
    return copy;
  }

  function list(filters) {
    const f = filters || {};
    const where = [];
    const params = [];
    if (f.status) { where.push('status = ?'); params.push(f.status); }
    if (f.category) { where.push('category = ?'); params.push(f.category); }
    if (f.band) { where.push('risk_band = ?'); params.push(f.band); }
    if (f.openOnly) { where.push("status != 'resolved'"); }
    if (f.days) {
      const from = new Date(Date.now() - f.days * 86400000).toISOString();
      where.push('created_at >= ?'); params.push(from);
    }
    if (f.q) {
      where.push('(description LIKE ? OR address LIKE ? OR ref LIKE ? OR reporter LIKE ?)');
      const like = '%' + f.q + '%';
      params.push(like, like, like, like);
    }
    const order = f.order || 'created_at DESC';
    const limit = f.limit ? ' LIMIT ' + Number(f.limit) : '';
    return DB.all('SELECT * FROM reports' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY ' + order + limit, params).map(parse);
  }

  function updateStatus(id, status, note, actor) {
    const report = get(id);
    if (!report) throw new Error('That report no longer exists.');
    const now = new Date().toISOString();
    const resolvedAt = status === 'resolved' ? now : null;
    DB.run('UPDATE reports SET status = ?, updated_at = ?, resolved_at = COALESCE(?, resolved_at) WHERE id = ?',
      [status, now, resolvedAt, Number(id)]);
    DB.run('INSERT INTO report_events (report_id, status, note, actor, created_at) VALUES (?,?,?,?,?)',
      [Number(id), status, note || 'Status moved to ' + status + '.', actor || 'Control Room', now]);
    return get(id);
  }

  function remove(id) {
    DB.run('DELETE FROM report_events WHERE report_id = ?', [Number(id)]);
    DB.run('DELETE FROM reports WHERE id = ?', [Number(id)]);
  }

  /* ------------------------------------------------------------------ stats */

  function stats(days) {
    const d = days || 30;
    const from = new Date(Date.now() - d * 86400000).toISOString();
    const total = DB.scalar('SELECT COUNT(*) FROM reports') || 0;
    const inRange = DB.scalar('SELECT COUNT(*) FROM reports WHERE created_at >= ?', [from]) || 0;
    const byStatus = {};
    DB.all('SELECT status, COUNT(*) AS n FROM reports GROUP BY status').forEach(function (r) { byStatus[r.status] = r.n; });
    const byBand = {};
    DB.all('SELECT risk_band, COUNT(*) AS n FROM reports GROUP BY risk_band').forEach(function (r) { byBand[r.risk_band] = r.n; });
    const byCategory = DB.all('SELECT category, COUNT(*) AS n FROM reports GROUP BY category ORDER BY n DESC');
    const open = total - (byStatus.resolved || 0);
    const overdue = DB.scalar("SELECT COUNT(*) FROM reports WHERE status != 'resolved' AND due_at < ?", [new Date().toISOString()]) || 0;
    const criticalOpen = DB.scalar("SELECT COUNT(*) FROM reports WHERE status != 'resolved' AND risk_band IN ('critical','high')") || 0;

    const resolvedRows = DB.all("SELECT created_at, resolved_at FROM reports WHERE status = 'resolved' AND resolved_at IS NOT NULL");
    const hours = resolvedRows.map(function (r) {
      return (new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / 3600000;
    }).sort(function (a, b) { return a - b; });
    const median = hours.length ? hours[Math.floor(hours.length / 2)] : null;

    // daily series for the range
    const labels = [], values = [];
    const dayMs = 86400000;
    const daysCount = Math.min(d, 30);
    for (let i = daysCount - 1; i >= 0; i--) {
      const start = new Date(Date.now() - i * dayMs);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start.getTime() + dayMs);
      const n = DB.scalar('SELECT COUNT(*) FROM reports WHERE created_at >= ? AND created_at < ?', [start.toISOString(), end.toISOString()]) || 0;
      labels.push(start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
      values.push(n);
    }

    // resolution time by category
    const resByCat = DB.all("SELECT category, created_at, resolved_at FROM reports WHERE status = 'resolved' AND resolved_at IS NOT NULL");
    const catTimes = {};
    resByCat.forEach(function (r) {
      const h = (new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / 3600000;
      (catTimes[r.category] = catTimes[r.category] || []).push(h);
    });
    const resolutionByCategory = Object.keys(catTimes).map(function (k) {
      const arr = catTimes[k].sort(function (a, b) { return a - b; });
      return { category: k, hours: arr[Math.floor(arr.length / 2)] };
    }).sort(function (a, b) { return b.hours - a.hours; });

    // hotspots: cluster open reports within ~600 m
    const openRows = DB.all("SELECT lat, lng, address, risk_band FROM reports WHERE status != 'resolved' AND lat IS NOT NULL");
    const clusters = [];
    openRows.forEach(function (row) {
      let hit = clusters.find(function (c) { return Seed.haversine(row.lat, row.lng, c.lat, c.lng) < 700; });
      if (!hit) {
        hit = { lat: row.lat, lng: row.lng, count: 0, addresses: [], worst: 'low' };
        clusters.push(hit);
      }
      hit.count++;
      if (row.address && hit.addresses.indexOf(row.address) < 0) hit.addresses.push(row.address);
      const order = { low: 0, moderate: 1, high: 2, critical: 3 };
      if (order[row.risk_band] > order[hit.worst]) hit.worst = row.risk_band;
    });
    clusters.sort(function (a, b) { return b.count - a.count; });

    return {
      total: total,
      inRange: inRange,
      open: open,
      resolved: byStatus.resolved || 0,
      reported: byStatus.reported || 0,
      triaged: byStatus.triaged || 0,
      inProgress: byStatus.in_progress || 0,
      byStatus: byStatus,
      byBand: byBand,
      byCategory: byCategory,
      overdue: overdue,
      criticalOpen: criticalOpen,
      medianResolution: median,
      series: { labels: labels, values: values },
      resolutionByCategory: resolutionByCategory,
      hotspots: clusters.slice(0, 5)
    };
  }

  function contextSummary(days) {
    const s = stats(days || 30);
    const cats = s.byCategory.map(function (c) {
      return (CFG.categories.find(function (x) { return x.id === c.category; }) || {}).label + ' ' + c.n;
    }).join(', ');
    return [
      'Live SENTINAL statistics (from the local SQLite database):',
      'Total reports: ' + s.total + '. Open: ' + s.open + ' (reported ' + s.reported + ', triaged ' + s.triaged + ', in progress ' + s.inProgress + '). Resolved: ' + s.resolved + '.',
      'Open high or critical: ' + s.criticalOpen + '. Overdue past SLA: ' + s.overdue + '.',
      'Median resolution time: ' + (s.medianResolution ? Math.round(s.medianResolution * 10) / 10 + ' hours' : 'no resolved reports yet') + '.',
      'Reports by category: ' + cats + '.',
      'Risk bands in the database: low ' + (s.byBand.low || 0) + ', moderate ' + (s.byBand.moderate || 0) + ', high ' + (s.byBand.high || 0) + ', critical ' + (s.byBand.critical || 0) + '.',
      'Top hotspots (open reports within 700 m): ' + s.hotspots.map(function (h) { return h.addresses[0] + ' (' + h.count + ')'; }).join('; ') + '.',
      'Risk model: ' + Risk.modelSummary()
    ].join('\n');
  }

  return {
    create: create, get: get, byRef: byRef, events: events, list: list, parse: parse,
    updateStatus: updateStatus, remove: remove, stats: stats, nearbyCount: nearbyCount,
    contextSummary: contextSummary
  };
})();

window.Reports = Reports;
