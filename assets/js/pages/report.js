/* SENTINAL — report submission page */

(function () {
  let severity = 3;
  let vision = null;
  let coords = { lat: null, lng: null };
  let map = null;
  let marker = null;

  function catSelect() {
    const el = document.getElementById('category');
    el.innerHTML = CFG.categories.map(function (c) {
      return '<option value="' + c.id + '">' + UI.esc(c.label) + '</option>';
    }).join('');
  }

  function currentInput() {
    return {
      category: document.getElementById('category').value || 'other',
      severity: severity,
      description: document.getElementById('description').value.trim(),
      address: document.getElementById('address').value.trim(),
      lat: coords.lat,
      lng: coords.lng
    };
  }

  function preview() {
    const input = currentInput();
    const nearby = coords.lat !== null ? Reports.nearbyCount(coords.lat, coords.lng, new Date().toISOString(), 400, 30) : 0;
    const result = Risk.score({
      category: input.category,
      severity: input.severity,
      description: input.description,
      at: new Date(),
      vision: vision,
      nearby: nearby
    });

    document.getElementById('gaugeNum').textContent = result.score;
    document.getElementById('gaugeNum').style.color = result.band === 'critical' ? '#ff8a92' : result.band === 'high' ? '#f6a267' : result.band === 'moderate' ? '#edc36b' : '#59dda4';
    document.getElementById('gaugeNeedle').style.left = 'calc(' + result.score + '% - 1px)';
    document.getElementById('previewBand').innerHTML = UI.riskBadge(result.band, result.score) +
      '<span class="muted" style="font-size:11.5px;margin-left:8px">' + UI.esc(Risk.explain(result).split('Target')[0]) + '</span>';
    document.getElementById('previewDept').textContent = result.department;
    document.getElementById('previewSla').textContent = result.slaHours + ' hours (' + UI.fmtHours(result.slaHours) + ')';
    document.getElementById('previewNearby').textContent = nearby + ' within 400 m';

    document.getElementById('previewFactors').innerHTML = result.factors.map(function (f) {
      return '<div class="factor"><span class="factor__name">' + UI.esc(f.name) + '</span>' +
        '<span class="factor__delta">' + (f.delta >= 0 ? '+' : '') + f.delta + '</span>' +
        '<span class="factor__why">' + UI.esc(f.why) + '</span></div>';
    }).join('') + '<div class="factor" style="border-top:1px solid var(--line-strong);margin-top:4px"><span class="factor__name" style="font-weight:600">Total</span><span class="factor__delta" style="color:var(--text)">' + result.score + '/100</span></div>';
  }

  function setError(fieldId, message) {
    const f = document.getElementById(fieldId);
    if (!f) return;
    f.classList.add('has-error');
    const box = f.querySelector('.field__error');
    if (box) box.textContent = message;
  }
  function clearErrors() {
    document.querySelectorAll('.field.has-error').forEach(function (f) {
      f.classList.remove('has-error');
      const box = f.querySelector('.field__error');
      if (box) box.textContent = '';
    });
    const ce = document.getElementById('confirmError');
    ce.textContent = '';
  }

  function validate() {
    clearErrors();
    let ok = true;
    if (!document.getElementById('category').value) { setError('catField', 'Choose the closest category.'); ok = false; }
    const addr = document.getElementById('address').value.trim();
    if (addr.length < 6) { setError('addrField', 'Give a location a crew could find (at least 6 characters).'); ok = false; }
    const desc = document.getElementById('description').value.trim();
    if (desc.length < 25) { setError('descField', 'Describe the hazard in at least 25 characters (' + desc.length + ' so far).'); ok = false; }
    const name = document.getElementById('reporter').value.trim();
    if (name.length < 2) { setError('nameField', 'Add your name so the desk knows who filed it.'); ok = false; }
    if (!document.getElementById('confirm').checked) {
      document.getElementById('confirmError').textContent = 'Tick the acknowledgement before submitting.';
      ok = false;
    }
    return ok;
  }

  function paintPhoto(result) {
    const host = document.getElementById('photoResult');
    if (!result) { host.innerHTML = ''; return; }
    host.innerHTML = '<div style="display:flex;gap:12px;align-items:flex-start;padding:10px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--surface-2)">' +
      '<img src="' + result.thumb + '" alt="Analysed photo thumbnail" style="width:88px;height:66px;object-fit:cover;border-radius:4px;border:1px solid var(--line-strong)" />' +
      '<div style="min-width:0;font-size:11.5px;color:var(--text-2);line-height:1.6">' +
      '<div style="color:var(--text);font-size:12px;font-weight:550;margin-bottom:2px">' + UI.esc(result.fileName) + '</div>' +
      result.width + '×' + result.height + ' · ' + result.kb + ' KB<br>' +
      'Brightness ' + result.meanLum + '/255 · contrast ' + result.contrast + ' · edges ' + result.edgeDensity + '%<br>' +
      'Dominant colour: <span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:' + result.dominant.hex + ';vertical-align:middle"></span> ' + UI.esc(result.dominant.name) + ' (' + result.dominant.pct + '%)' +
      '<div style="margin-top:4px;color:var(--muted)">' + UI.esc(result.flags.join(' ')) + '</div>' +
      '</div></div>';
  }

  function resetForm() {
    severity = 3;
    vision = null;
    coords = { lat: null, lng: null };
    document.querySelectorAll('#severity button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.sev === '3' ? 'true' : 'false');
    });
    document.getElementById('sevHint').textContent = '3 — Moderate: could injure someone if left';
    document.getElementById('coordLabel').textContent = 'no coordinates selected';
    document.getElementById('descCount').textContent = '0';
    document.getElementById('photoResult').innerHTML = '';
    document.getElementById('confirmError').textContent = '';
    if (marker && map) { map.removeLayer(marker); marker = null; }
    clearErrors();
    preview();
  }

  UI.boot(async function () {
    const session = Auth.require();
    if (!session) return;
    UI.renderShell('report', { title: 'File a report', subtitle: 'Scored as you type' });
    await DB.init();

    catSelect();
    document.getElementById('reporter').value = session.display;

    // map picker
    map = MapView.base(document.getElementById('pickmap'), { zoom: 14, scrollWheelZoom: false });
    setTimeout(function () { map.invalidateSize(); }, 60);

    function drop(lat, lng, zoom) {
      coords.lat = Math.round(lat * 1e6) / 1e6;
      coords.lng = Math.round(lng * 1e6) / 1e6;
      if (!marker) {
        marker = L.marker([lat, lng], { icon: MapView.pin('moderate', { size: 16 }), draggable: true }).addTo(map);
        marker.on('dragend', function () {
          const p = marker.getLatLng();
          drop(p.lat, p.lng);
        });
      } else {
        marker.setLatLng([lat, lng]);
      }
      document.getElementById('coordLabel').textContent = coords.lat.toFixed(5) + ', ' + coords.lng.toFixed(5);
      if (zoom) map.setView([lat, lng], zoom);
      preview();
    }

    map.on('click', function (e) { drop(e.latlng.lat, e.latlng.lng); });

    document.getElementById('geoBtn').addEventListener('click', function () {
      if (!navigator.geolocation) {
        UI.toast('error', 'Location not available', 'This browser does not expose a location API.');
        return;
      }
      const btn = this;
      UI.setBusy(btn, true, 'Locating…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        UI.setBusy(btn, false);
        drop(pos.coords.latitude, pos.coords.longitude, 17);
        UI.toast('ok', 'Location captured', 'Accuracy about ' + Math.round(pos.coords.accuracy) + ' m.');
      }, function (err) {
        UI.setBusy(btn, false);
        const msg = err.code === 1 ? 'Location permission was denied. Click the map instead.' :
          err.code === 2 ? 'The device could not get a fix. Click the map instead.' :
            'Location timed out. Click the map instead.';
        UI.toast('warn', 'Could not use your location', msg);
      }, { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 });
    });

    // severity control
    document.querySelectorAll('#severity button').forEach(function (b) {
      b.addEventListener('click', function () {
        severity = Number(b.dataset.sev);
        document.querySelectorAll('#severity button').forEach(function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        const s = CFG.severity.find(function (x) { return x.value === severity; });
        document.getElementById('sevHint').textContent = s.label + ': ' + s.hint;
        preview();
      });
    });

    ['category', 'description', 'address'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', preview);
      document.getElementById(id).addEventListener('change', preview);
    });

    document.getElementById('description').addEventListener('input', function () {
      document.getElementById('descCount').textContent = this.value.trim().length;
    });

    document.getElementById('photo').addEventListener('change', async function () {
      const file = this.files && this.files[0];
      const host = document.getElementById('photoResult');
      if (!file) { vision = null; paintPhoto(null); preview(); return; }
      host.innerHTML = '<div style="display:flex;gap:8px;align-items:center;font-size:12px;color:var(--muted)"><span class="loader"></span>Analysing the image on this device…</div>';
      try {
        vision = await Vision.analyse(file);
        paintPhoto(vision);
        preview();
      } catch (err) {
        vision = null;
        host.innerHTML = '';
        setError('photoField', err.message);
        preview();
      }
    });

    document.getElementById('resetBtn').addEventListener('click', function (e) {
      e.preventDefault();
      document.getElementById('reportForm').reset();
      resetForm();
      UI.toast('ok', 'Form cleared', 'Nothing was saved.');
    });

    document.getElementById('reportForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validate()) {
        const firstError = document.querySelector('.field.has-error');
        if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
        UI.toast('error', 'Report not submitted', 'Fix the highlighted fields and submit again.');
        return;
      }
      const btn = document.getElementById('submitBtn');
      UI.setBusy(btn, true, 'Saving…');
      try {
        const input = currentInput();
        const out = Reports.create({
          category: input.category,
          severity: input.severity,
          description: input.description,
          address: input.address,
          lat: input.lat,
          lng: input.lng,
          reporter: document.getElementById('reporter').value.trim(),
          contact: document.getElementById('contact').value.trim(),
          photoName: vision ? vision.fileName : null,
          vision: vision
        });
        DB.flush();
        UI.setBusy(btn, false);
        UI.refreshOpenBadge();

        const m = UI.modal({
          title: 'Report saved',
          body: '<div style="display:flex;flex-direction:column;gap:12px">' +
            '<div style="display:flex;gap:12px;align-items:center">' + UI.riskBadge(out.risk.band, out.risk.score) +
            '<span class="mono" style="font-size:13px">' + UI.esc(out.ref) + '</span></div>' +
            '<div class="kv"><dt>Department</dt><dd>' + UI.esc(out.risk.department) + '</dd>' +
            '<dt>SLA target</dt><dd>' + out.risk.slaHours + ' hours</dd>' +
            '<dt>Stored in</dt><dd>This browser\'s SQLite database</dd></div>' +
            '<p style="font-size:12px;color:var(--muted);margin:0">No authority or emergency service was contacted. Follow the report in the resolution tracker or open it on the map.</p>' +
            '</div>',
          foot: '<a class="btn" href="map.html">Hazard map</a>' +
            '<a class="btn" href="tracker.html">Resolution tracker</a>' +
            '<a class="btn btn--primary" href="report-detail.html?id=' + out.id + '">Open report</a>'
        });
        UI.toast('ok', 'Report ' + out.ref + ' saved', 'Risk ' + out.risk.score + '/100 · ' + Risk.bandLabel(out.risk.band));

        document.getElementById('reportForm').reset();
        resetForm();
        document.getElementById('reporter').value = session.display;
        m.el.addEventListener('click', function (ev) {
          if (ev.target === m.el) m.close();
        });
      } catch (err) {
        UI.setBusy(btn, false);
        UI.toast('error', 'Could not save the report', err.message);
      }
    });

    preview();
    PIP.mount();
    Nova.mount();
  });
})();
