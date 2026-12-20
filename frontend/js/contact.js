(function () {
  const { api, esc, toast } = App;
  api('/public/settings').then(({ settings: s }) => {
    document.getElementById('contactInfo').innerHTML = '<h2 class="h5">Get in touch</h2><p class="mb-2"><i class="bi bi-envelope text-primary me-2"></i>' + esc(s.contactEmail) + '</p><p class="mb-2"><i class="bi bi-telephone text-primary me-2"></i>' + esc(s.contactPhone || '-') + '</p><p class="mb-0"><i class="bi bi-geo-alt text-primary me-2"></i>' + esc(s.address || '-') + '</p>';
  }).catch(() => {});
  document.getElementById('contactForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const b = e.submitter; b.disabled = true;
    try { toast((await api('/public/contact', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) })).message); e.target.reset(); } catch (err) { toast(err.message, 'error'); } finally { b.disabled = false; }
  });
})();
