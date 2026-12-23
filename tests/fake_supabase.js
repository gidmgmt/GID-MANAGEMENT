// Test stand-in for supabase-js (never touches the real database). Every call goes through the fetch the app gives
// createClient (global.fetch), so a test can see the headers the app sends. Tables answer with the demo seed.
(function () {
  var DB = null; function db() { if (!DB) DB = window.GID.seed(); return DB; }
  window.supabase = { createClient: function (url, key, opts) {
    var f = (opts && opts.global && opts.global.fetch) || fetch.bind(window);
    function call(path, body) {
      return f(url + path, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", apikey: key }, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) { return r.json(); });
    }
    function q(t) {
      var res = { data: (db()[t] || []).slice(), error: null, status: 200 };
      var p = { select: function () { return p; }, limit: function () { return p; }, range: function () { return p; }, order: function () { return p; }, eq: function () { return p; },
        neq: function () { return p; }, gt: function () { res.data = []; return p; }, insert: function () { return p; }, update: function () { return p; },
        delete: function () { return p; }, upsert: function () { return p; },
        then: function (a, b) { return call("/rest/v1/" + t).then(function () { return res; }, function () { return res; }).then(a, b); } };
      return p;
    }
    return {
      from: q,
      storage: { from: function () { return { upload: function () { return Promise.resolve({}); }, getPublicUrl: function () { return { data: { publicUrl: "" } }; } }; } },
      rpc: function (n, a) { return call("/rest/v1/rpc/" + n, a || {}).then(function (j) { return { data: j, error: null, status: 200 }; }, function (e) { return { data: null, error: { message: String(e) }, status: 0 }; }); }
    };
  } };
})();
