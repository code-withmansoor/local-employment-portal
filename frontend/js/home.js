(function () {
  const { api, esc, empty } = App;
  document.getElementById('heroSearch').addEventListener('submit', (e) => {
    e.preventDefault(); const p = new URLSearchParams();
    new FormData(e.target).forEach((v, k) => { if (String(v).trim()) p.set(k, String(v).trim()); });
    location.href = '/jobs.html?' + p.toString();
  });
  const fill = async (id, url, card, msg) => {
    const el = document.getElementById(id);
    try { const d = await api(url); el.innerHTML = d.items.length ? d.items.map(Cards[card]).join('') : '<div class="col-12">' + empty(msg) + '</div>'; }
    catch (e) { el.innerHTML = '<div class="col-12">' + App.errorBox(e.message) + '</div>'; }
  };
  fill('homeJobs', '/public/jobs?limit=6', 'job', 'No jobs published yet. Check back soon.');
  fill('homeInterns', '/public/internships?limit=3', 'internship', 'No internships published yet.');
  fill('homeTraining', '/public/training?limit=3', 'training', 'No training programs published yet.');
  fill('homeCompanies', '/public/companies?limit=6', 'company', 'No verified companies yet.');
  fill('homeCampus', '/public/campus?limit=3', 'campus', 'No campus drives announced yet.');
  api('/public/stats').then(s => {
    const items = [['briefcase', s.jobs, 'Open jobs'], ['building', s.companies, 'Companies'], ['people', s.students, 'Students'], ['book', s.programs, 'Training programs']];
    document.getElementById('heroStats').innerHTML = items.map(i => '<div class="col-6"><div class="stat-card"><div class="stat-icon"><i class="bi bi-' + i[0] + '"></i></div><div><div class="stat-num">' + i[1] + '</div><div class="stat-label">' + i[2] + '</div></div></div></div>').join('');
    document.getElementById('statsRow').innerHTML = [['Jobs', s.jobs], ['Internships', s.internships], ['Companies', s.companies], ['Students', s.students], ['Programs', s.programs]]
      .map(i => '<div class="col"><div class="stat-num text-primary">' + i[1] + '</div><div class="stat-label">' + i[0] + '</div></div>').join('');
  }).catch(() => {});
})();
