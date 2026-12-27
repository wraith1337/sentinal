/* =============================================================================
   SENTINAL — district dataset
   Seeded once into a brand-new database so the dashboard, map, tracker and
   analytics have something real to work on. Rows describe a central district.
   ============================================================================= */

const Seed = (function () {
  const USERS = [
    { username: 'admin', display_name: 'Control Room', role: 'admin' },
    { username: 'demo', display_name: 'Field Reporter', role: 'citizen' }
  ];

  // daysAgo, category, severity, address, lat, lng, description, status, reporter
  const REPORTS = [
    { daysAgo: 0.15, category: 'road', severity: 5, address: 'Chelmsford Road, near the Minto Road junction', lat: 28.6392, lng: 77.2211, description: 'Road cave-in about 1.5 m wide in the left lane. Two-wheelers are swerving into oncoming traffic to avoid it and it has grown since last night.', status: 'reported', reporter: 'R. Sharma' },
    { daysAgo: 0.9, category: 'structural', severity: 5, address: 'Kasturba Gandhi Marg, building 12', lat: 28.6301, lng: 77.2233, description: 'A loose facade panel is hanging over the footpath about 4 m up. It moves in the wind and pedestrians are walking straight under it, including school children at pickup time.', status: 'reported', reporter: 'M. Iyer' },
    { daysAgo: 1.4, category: 'electrical', severity: 5, address: 'Minto Road, bus stop opposite the market', lat: 28.6367, lng: 77.2244, description: 'Exposed live wire hanging from the pole at head height beside the bus stop. Sparks when a bus passes. People are still queuing underneath it.', status: 'triaged', reporter: 'A. Kumar' },
    { daysAgo: 1.6, category: 'fire', severity: 3, address: 'N Block market, rear service lane', lat: 28.6329, lng: 77.2199, description: 'Fire exit of the market block is blocked by stacked stock and a parked handcart. If there is a fire in the lane nobody gets out that way.', status: 'reported', reporter: 'S. Bhatia' },
    { daysAgo: 2.2, category: 'safety', severity: 3, address: 'Shivaji Stadium bus terminal, underpass steps', lat: 28.6292, lng: 77.2126, description: 'Broken railing on the underpass steps, a 2 m gap with a drop to the road below. No barrier or warning tape.', status: 'reported', reporter: 'P. Nair' },
    { daysAgo: 2.6, category: 'electrical', severity: 3, address: 'Tolstoy Marg, outside the metro substation', lat: 28.6272, lng: 77.2222, description: 'Street light pole is leaning after a vehicle hit it. The junction box at the base is open with the cover missing.', status: 'reported', reporter: 'K. Menon' },
    { daysAgo: 3.1, category: 'safety', severity: 4, address: 'Rajiv Chowk, exit 7 stairwell', lat: 28.6328, lng: 77.2199, description: 'Crowd barrier has fallen across the stairwell and people are climbing over it during the evening rush. Repeatedly blocked on weekdays.', status: 'triaged', reporter: 'D. Sethi' },
    { daysAgo: 4.2, category: 'drainage', severity: 4, address: 'Baba Kharak Singh Marg, near the hospital gate', lat: 28.6289, lng: 77.2093, description: 'Storm drain is blocked and the road floods to ankle depth within minutes of rain. Ambulances are slowing down at the gate and the water reaches the hospital ramp.', status: 'in_progress', reporter: 'V. Rao' },
    { daysAgo: 5.5, category: 'fire', severity: 4, address: 'Gole Market, lane 3', lat: 28.6367, lng: 77.2074, description: 'LPG smell through the lane and cylinders stored in the open next to a tea stall burner. Strong smell again this week.', status: 'in_progress', reporter: 'N. Gupta' },
    { daysAgo: 6.3, category: 'road', severity: 3, address: 'Windsor Place, opposite the state bank', lat: 28.6306, lng: 77.2201, description: 'Manhole cover missing, open pit about 60 cm across in the parking lane. Someone has put a plastic chair next to it as a warning.', status: 'in_progress', reporter: 'T. Fernandes' },
    { daysAgo: 7.4, category: 'drainage', severity: 3, address: 'Panchkuian Road, near the bus depot', lat: 28.6407, lng: 77.2101, description: 'Open drain along the footpath with no cover for about 15 m. Pedestrians walk in the road to avoid it.', status: 'triaged', reporter: 'R. Sharma' },
    { daysAgo: 9.1, category: 'lighting', severity: 3, address: 'Janpath, opposite Handloom House', lat: 28.6259, lng: 77.2199, description: 'Three street lights out along the stretch, the whole pavement is dark after 8 pm. Women walking from the metro are taking the road instead.', status: 'triaged', reporter: 'L. Dsouza' },
    { daysAgo: 10.4, category: 'structural', severity: 4, address: 'Regal Building, rear walkway', lat: 28.6303, lng: 77.2175, description: 'Cracked parapet over the walkway, a chunk has already fallen onto the pavement. The crack has widened over the last month.', status: 'in_progress', reporter: 'M. Iyer' },
    { daysAgo: 12.2, category: 'road', severity: 4, address: 'Barakhamba Road, near metro gate 4', lat: 28.6301, lng: 77.2237, description: 'Cluster of deep potholes across the bus lane, one is over a foot wide. Buses are braking hard and two-wheelers are going into the next lane.', status: 'in_progress', reporter: 'A. Kumar' },
    { daysAgo: 16.5, category: 'other', severity: 2, address: 'Connaught Place, central park north lawn', lat: 28.6328, lng: 77.2197, description: 'Broken bench with a jagged metal edge sticking up at seat height. Two planks missing.', status: 'resolved', reporter: 'P. Nair' },
    { daysAgo: 18.3, category: 'waste', severity: 2, address: 'Connaught Place, N Block service lane', lat: 28.6342, lng: 77.2183, description: 'Bins overflowing for four days, waste spreading onto the footpath and into the drain mouth.', status: 'resolved', reporter: 'S. Bhatia' },
    { daysAgo: 21.1, category: 'lighting', severity: 2, address: 'Barakhamba lane, service road by the school', lat: 28.6296, lng: 77.2251, description: 'Dark stretch of about 80 m outside the school gate, two poles not working. Children cross here at 7 am and after dark.', status: 'resolved', reporter: 'K. Menon' },
    { daysAgo: 24.6, category: 'waste', severity: 1, address: 'Hanuman Mandir lane, corner plot', lat: 28.6339, lng: 77.2118, description: 'Construction debris dumped on the corner for a week, blocking half the footpath.', status: 'resolved', reporter: 'T. Fernandes' }
  ];

  function iso(d) { return new Date(d).toISOString(); }

  function apply() {
    const now = Date.now();
    if (window.Auth && Auth.SEED_ACCOUNTS) {
      DB.run('DELETE FROM accounts');
      Auth.SEED_ACCOUNTS.forEach(function (a) {
        DB.run('INSERT OR IGNORE INTO accounts (username, display_name, email, role, salt, hash, created_at) VALUES (?,?,?,?,?,?,?)',
          [a.username, a.display, a.email, a.role, a.salt, a.hash, iso(now - 86400000 * 40)]);
      });
    }

    USERS.forEach(function (u) {
      DB.run('INSERT OR IGNORE INTO users (username, display_name, role, created_at) VALUES (?,?,?,?)',
        [u.username, u.display_name, u.role, iso(now - 86400000 * 40)]);
    });

    let seq = 0;
    REPORTS.slice().sort(function (a, b) { return b.daysAgo - a.daysAgo; }).forEach(function (r) {
      seq++;
      const created = now - r.daysAgo * 86400000;
      const nearby = countNearby(r.lat, r.lng, created, 400, 30);
      const result = Risk.score({
        category: r.category,
        severity: r.severity,
        description: r.description,
        at: new Date(created),
        vision: null,
        nearby: nearby
      });
      const dueAt = created + result.slaHours * 3600000;
      const year = new Date(created).getFullYear();
      const ref = 'SENT-' + year + '-' + String(seq).padStart(4, '0');
      const resolvedAt = r.status === 'resolved' ? created + (now - created) * 0.82 : null;

      const id = DB.insert(
        'INSERT INTO reports (ref, category, severity, description, address, lat, lng, reporter, contact, photo_name, vision, risk_score, risk_band, risk_factors, department, sla_hours, due_at, status, created_at, updated_at, resolved_at) ' +
        'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [ref, r.category, r.severity, r.description, r.address, r.lat, r.lng, r.reporter, null, null, null,
          result.score, result.band, JSON.stringify(result.factors), result.department, result.slaHours,
          iso(dueAt), r.status, iso(created), iso(resolvedAt || created), resolvedAt ? iso(resolvedAt) : null]
      );

      const events = [
        { status: 'reported', note: 'Report received through the SENTINAL web form. Risk engine scored it ' + result.score + '/100.', actor: r.reporter, at: created }
      ];
      if (['triaged', 'in_progress', 'resolved'].indexOf(r.status) >= 0) {
        events.push({ status: 'triaged', note: 'Triaged and routed to ' + result.department + '.', actor: 'Control Room', at: created + (now - created) * 0.22 });
      }
      if (['in_progress', 'resolved'].indexOf(r.status) >= 0) {
        events.push({ status: 'in_progress', note: 'Work order opened with ' + result.department + '.', actor: 'Control Room', at: created + (now - created) * 0.44 });
      }
      if (r.status === 'resolved') {
        events.push({ status: 'resolved', note: 'Fix verified on site and closed out.', actor: 'Control Room', at: resolvedAt });
      }
      events.forEach(function (e) {
        DB.run('INSERT INTO report_events (report_id, status, note, actor, created_at) VALUES (?,?,?,?,?)',
          [id, e.status, e.note, e.actor, iso(e.at)]);
      });
    });
  }

  function countNearby(lat, lng, beforeTs, radiusM, days) {
    const rows = DB.all('SELECT lat, lng, created_at FROM reports WHERE lat IS NOT NULL');
    let n = 0;
    rows.forEach(function (row) {
      const t = new Date(row.created_at).getTime();
      if (t > beforeTs || beforeTs - t > days * 86400000) return;
      if (haversine(lat, lng, row.lat, row.lng) <= radiusM) n++;
    });
    return n;
  }

  function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = function (d) { return d * Math.PI / 180; };
    const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  return { apply: apply, haversine: haversine };
})();

window.Seed = Seed;
