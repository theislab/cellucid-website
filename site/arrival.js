// The page's first script. The app stood at this address until it moved to app.cellucid.com.
(function () {
  var asked = window.location.search + window.location.hash;
  // A link that names something is the app's, and goes to it whole.
  if (asked !== '') { window.location.replace('https://app.cellucid.com/' + asked); return; }
  if (!('serviceWorker' in navigator)) return;
  // The app's service worker would go on answering here. It goes, with the files it held; what a person kept stays.
  navigator.serviceWorker.getRegistrations().then(function (all) { all.forEach(function (one) { one.unregister(); }); });
  caches.keys().then(function (names) {
    names.forEach(function (name) { if (name.indexOf('cellucid-code-') === 0) caches.delete(name); });
  });
}());
