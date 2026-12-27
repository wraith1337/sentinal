/* SENTINAL — field guide page */

(function () {
  UI.boot(async function () {
    const session = Auth.require();
    if (!session) return;
    UI.renderShell('guide', { title: 'Field guide', subtitle: 'How SENTINAL decides' });
    await DB.init();

    document.getElementById('modelBody').innerHTML = Risk.modelSummary()
      .split('. ')
      .filter(Boolean)
      .map(function (line) { return '<p style="margin:0 0 8px">' + UI.esc(line.replace(/\.$/, '')) + '.</p>'; })
      .join('');

    document.getElementById('statusRows').innerHTML = CFG.statuses.map(function (s, i) {
      return '<tr><td>' + UI.statusBadge(s.id) + '</td><td>' + UI.esc(s.desc) + '</td>' +
        '<td class="muted">' + (i === 0 ? 'The reporter, on submit' : 'Administrator') + '</td></tr>';
    }).join('');

    document.getElementById('catRows').innerHTML = CFG.categories.map(function (c) {
      return '<tr><td>' + UI.categoryChip(c.id) + '</td><td>' + UI.esc(c.dept) + '</td><td class="mono">' + c.weight + '</td></tr>';
    }).join('');

    document.getElementById('pipBtn').addEventListener('click', function () { PIP.ask('How should I write a report about a hazard I am not sure how to categorise?'); });

    PIP.mount();
    Nova.mount();
  });
})();
