// Calm motion is carried in links only (?motion=reduce). Nothing is stored.
const q = new URLSearchParams(location.search);
const calm = document.getElementById('calm');
calm.checked = q.get('motion') === 'reduce';
function apply() {
  document.querySelectorAll('a[data-keep]').forEach((a) => {
    const base = a.getAttribute('href').split('?')[0];
    a.setAttribute('href', calm.checked ? `${base}?motion=reduce` : base);
  });
}
calm.addEventListener('change', apply);
apply();
