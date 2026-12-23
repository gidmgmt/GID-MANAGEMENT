// v95 test stand-in for supabase-js with a server that keeps its data (tests/test_v95_offline.py answers the requests).
// Every call goes through the fetch the app gives createClient, so "no internet" in the test makes it fail like the real one.
(function () {
  window.supabase = { createClient: function (url, key, opts) {
    var f = (opts && opts.global && opts.global.fetch) || fetch.bind(window);
    function call(path, body) {
      return f(url + path, { method: "POST", headers: { "content-type": "application/json", apikey: key }, body: JSON.stringify(body || {}) })
        .then(function (r) { return r.json(); })
        .then(function (j) { return { data: j.data === undefined ? null : j.data, error: j.error || null, status: j.error ? 400 : 200 }; },
          function (e) { return { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }; });
    }
    function q(t) {
      var st = { op: "select", t: t, filters: [], body: null };
      var p = {
        select: function () { return p; }, limit: function () { return p; }, range: function () { return p; }, order: function () { return p; },
        eq: function (c, v) { st.filters.push(["eq", c, v]); return p; }, neq: function () { return p; },
        gt: function (c, v) { st.filters.push(["gt", c, v]); return p; },
        insert: function (rows) { st.op = "insert"; st.body = Array.isArray(rows) ? rows : [rows]; return p; },
        update: function (patch) { st.op = "update"; st.body = patch; return p; },
        upsert: function (rows) { st.op = "upsert"; st.body = Array.isArray(rows) ? rows : [rows]; return p; },
        delete: function () { st.op = "delete"; return p; },
        then: function (a, b) { return call("/rest/v1/" + t, st).then(a, b); }
      };
      return p;
    }
    return {
      from: q,
      storage: { from: function () { return { upload: function () { return call("/storage/v1/object", {}).then(function (r) { return r.error ? r : { data: {}, error: null }; }); },
        getPublicUrl: function (path) { return { data: { publicUrl: "https://example.invalid/" + path } }; } }; } },
      rpc: function (n, a) { return call("/rest/v1/rpc/" + n, a || {}); }
    };
  } };
})();
