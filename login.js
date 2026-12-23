/* GID Management System - v121 (chosen by Jack): the look of the sign-in screen, "River" (night) and "Daylight" (day).
   index.html keeps every sign-in rule and message; this file only gives:
     GID_LOGIN.shell(card)      the page around the card: logo, slogan, moving water
     GID_LOGIN.mount(main, o)   starts the water, the day / night menu and the EN / Khmer slider (o.onLang(lang))
     GID_LOGIN.step(form, i)    one question at a time: shows the boxes with data-step="i"
   Look: localStorage "gid-login-look" = night (normal) | day | auto (day 06:00-18:00 Phnom Penh). It does not touch the app's own theme. */
(function () {
  "use strict";
  var LS = "gid-login-look", MODES = [["auto", "Auto", "Changes with the time"], ["day", "Day", "Bright"], ["night", "Night", "Dark"]];
  var IC = { auto: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', day: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/>', night: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>', cv: '<path d="m5 9 7 7 7-7"/>', tk: '<path d="m4 12.5 5.5 5.5L20 7"/>' };
  var svg = function (n, c) { return '<svg class="' + (c || "") + '" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + "</svg>"; };
  var calm = false; try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* ignore */ }
  var still = function () { return calm || (navigator.webdriver && !window.GID_TEST_LOGIN_ANIM); };   // tests: one still picture
  function mode() { var v = null; try { v = localStorage.getItem(LS); } catch (e) { /* ignore */ } return v === "day" || v === "auto" ? v : "night"; }   // night is the normal look (Jack)
  function hour() { try { return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Phnom_Penh", hour: "2-digit", hourCycle: "h23" }).format(new Date())); } catch (e) { return (new Date().getUTCHours() + 7) % 24; } }
  function isDay() { var m = mode(), h = hour(); return m === "day" || (m === "auto" && h >= 6 && h < 18); }
  function menu() {
    return '<div class="lg-md"><button type="button" class="lg-mb" data-lgmenu aria-haspopup="true" aria-expanded="false" aria-label="Day or night"><span class="lg-mi" style="display:flex">' + svg(mode()) + "</span>" + svg("cv", "cv") + '</button><div class="lg-mn" role="menu" hidden>' +
      MODES.map(function (m) { return '<button type="button" role="menuitemradio" data-lgmode="' + m[0] + '">' + svg(m[0]) + "<span><span>" + m[1] + "</span><small>" + m[2] + "</small></span>" + svg("tk", "tk") + "</button>"; }).join("") + "</div></div>";
  }
  function lang() {
    var km = window.I18N && window.I18N.lang === "km";
    return '<div class="lg-lang notr" role="switch" tabindex="0" aria-checked="' + (km ? "true" : "false") + '" aria-label="ខ្មែរ / English"><i></i><span class="' + (km ? "" : "on") + '">EN</span><span class="' + (km ? "on" : "") + '">ខ្មែរ</span></div>';
  }
  function shell(card) {
    return '<main class="gate lg' + (isDay() ? " lt" : "") + '"><canvas aria-hidden="true"></canvas><div class="lg-in"><div class="lg-left"><div class="lg-hd"><div class="lg-br"><img src="img/logo-mark.png" alt="" width="64" height="69"><span><span class="notr">Green In Design</span><small>Management System</small></span></div>' + menu() + "</div>" +
      '<div class="lg-say"><p class="lg-sl"><span>Every site.</span><span>Every team.</span><span class="one">One place.</span></p><p>Reports, approvals, drawings, money and chat for the whole GID team.</p><ul class="lg-ch"><li>Site reports</li><li>Approvals</li><li>Documents</li><li>Chat</li></ul></div>' +
      '<div class="lg-sv"><span>Structure</span> · <span>Architecture</span> · MEP · ELV</div></div><div class="gate-card lg-card" id="gcard">' + card + "</div></div></main>";
  }

  /* ---- one question at a time ---- */
  function step(form, i, focus) {
    var n = Number(form.dataset.steps) || 1, last = i >= n - 1, b = form.querySelector(".gate-go"), who = form.querySelector(".lg-who");
    var moved = form.dataset.at != null && Number(form.dataset.at) !== i;
    form.dataset.at = i;
    form.querySelectorAll("[data-step]").forEach(function (el) { el.classList.toggle("lg-off", Number(el.dataset.step) !== i); if (moved && Number(el.dataset.step) === i && !calm) { el.classList.remove("lg-sw"); void el.offsetWidth; el.classList.add("lg-sw"); } });
    if (who) { who.classList.toggle("lg-off", i === 0); var t = who.querySelector(".lg-wt"), src = form.dataset.who && document.getElementById(form.dataset.who); t.textContent = src ? src.value.trim() : (i + 1) + " / " + n; }
    if (b) { delete b.dataset.label; b.textContent = last ? b.dataset.done : "Next"; tr(b); }
    if (focus) { var inp = form.querySelector('[data-step="' + i + '"] input:not([type=checkbox])'); if (inp) inp.focus(); }
  }
  function at(form) { return Number(form.dataset.at) || 0; }
  function whoRow() { return '<div class="lg-who lg-off"><b class="lg-wt notr"></b><button type="button" class="gate-link" data-lgback>Back</button></div>'; }
  function tr(el) { if (typeof window.translateNow === "function") window.translateNow(el); }

  /* ---- the moving water: a small picture program run by the graphics chip; plain colours when the phone has none ---- */
  var HEAD = "precision highp float;uniform vec2 r,m;uniform float t,k;" +
    "float h(vec2 p){float a=0.;p+=vec2(sin(p.y*1.3+t*.3),cos(p.x*1.1-t*.22))*.55;a+=sin(p.x*1.5+p.y*2.6+t*.45);p+=vec2(sin(p.y*2.3-t*.35),sin(p.x*1.9+t*.27))*.4;a+=.55*sin(p.x*2.1-p.y*3.6-t*.5);a+=(.22+k*.1)*sin(p.x*4.+p.y*5.2+t*.9);return a;}" +
    "vec2 fld(){vec2 u=gl_FragCoord.xy/min(r.x,r.y),d=u-m*r/min(r.x,r.y);u+=d*.35*exp(-dot(d,d)*9.);u.x*=.75;return mat2(.86,-.5,.5,.86)*u*1.55;}void main(){vec2 u=fld();float e=.012,a=h(u),y=gl_FragCoord.y/r.y;";
  var NIGHT = "vec3 n=normalize(vec3((a-h(u+vec2(e,0.)))/e,(a-h(u+vec2(0.,e)))/e,3.2));float d=max(dot(n,normalize(vec3(-.5,.75,.6))),0.),s=pow(max(dot(n,normalize(vec3(-.35,.55,1.))),0.),26.);" +
    "vec3 c=mix(vec3(.012,.13,.075),vec3(.07,.43,.19),d);c=mix(c,vec3(.02,.34,.28),smoothstep(.2,1.6,a)*.55);c+=vec3(.62,.86,.28)*s*.5;c*=.66+.36*d;c*=mix(1.,.6,smoothstep(.25,.6,y)*(1.-smoothstep(.72,1.,y)))*mix(.42,1.,smoothstep(.12,.32,y));gl_FragColor=vec4(c,1.);}";
  var DAY = "vec3 n=normalize(vec3((a-h(u+vec2(e,0.)))/e,(a-h(u+vec2(0.,e)))/e,3.6));float d=max(dot(n,normalize(vec3(-.5,.75,.7))),0.),s=pow(max(dot(n,normalize(vec3(-.35,.55,1.))),0.),20.);" +
    "vec3 c=mix(vec3(.60,.84,.62),vec3(.95,.99,.93),smoothstep(.1,.85,d));c=mix(c,vec3(.72,.93,.90),smoothstep(.1,1.6,a)*.5);c=mix(c,vec3(.80,.93,.55),smoothstep(.5,1.7,-a)*.45);c+=s*.22;c=mix(c,vec3(.97,1.,.96),.62*smoothstep(.2,.5,y)*(1.-smoothstep(.85,1.1,y))+.25);gl_FragColor=vec4(c,1.);}";
  var clock = 8;   // the water goes on from where it was when the screen is drawn again
  function water(main) {
    var cv = main.querySelector("canvas"), g = null, progs = {}, P = null, M = [.7, .4], G = [.7, .4], kick = 0, last = 0, max = 950, slow = 0, gap = 0, seen = 0;
    try { g = cv.getContext("webgl", { antialias: false, powerPreference: "low-power" }); } catch (e) { g = null; }
    if (!g) { cv.remove(); return { day: function () {}, kick: function () {} }; }
    try { if (matchMedia("(pointer: coarse)").matches) gap = 30; } catch (e) { /* ignore */ }   // phones: about 30 pictures a second (battery)
    function shader(type, src) { var s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error("shader"); return s; }
    function prog(name) {
      if (progs[name]) return progs[name];
      var p = g.createProgram(); g.attachShader(p, shader(g.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); g.attachShader(p, shader(g.FRAGMENT_SHADER, HEAD + (name === "day" ? DAY : NIGHT)));
      g.bindAttribLocation(p, 0, "a"); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error("link");
      return (progs[name] = { p: p, u: ["r", "m", "t", "k"].map(function (n) { return g.getUniformLocation(p, n); }) });
    }
    function off() { cv.remove(); P = null; g = null; }
    function day(on) { if (!g) return; try { P = prog(on ? "day" : "night"); g.useProgram(P.p); paint(performance.now()); } catch (e) { off(); } }
    function paint(now) {
      if (!g || !P) return;
      var W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
      var D = Math.min(1, max / Math.max(W, H)), w = Math.max(1, W * D | 0), h = Math.max(1, H * D | 0), dt = Math.min(.06, (now - (last || now)) / 1000);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      g.viewport(0, 0, w, h); kick *= .96; clock += dt * (1 + kick * 1.3); G = G.map(function (v, i) { return v + (M[i] - v) * .07; });
      g.uniform2f(P.u[0], w, h); g.uniform2f(P.u[1], G[0], G[1]); g.uniform1f(P.u[2], clock); g.uniform1f(P.u[3], kick); g.drawArrays(g.TRIANGLES, 0, 3);
      if (last && now - last > 70 && now - last < 400) { if (++slow > 25 && max > 320) { max = Math.round(max * .66); slow = 0; } }   // a slow phone gets a smaller picture
      last = now;
    }
    function loop(now) {
      if (!cv.isConnected || !g) return;
      requestAnimationFrame(loop);
      if (document.hidden) { last = 0; return; }
      if (document.getElementById("gid-splash") && seen) return;   // the start-up intro covers it: wait
      if (last && now - last < gap) return;
      seen = 1; paint(now);
    }
    try {
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    } catch (e) { off(); }
    cv.addEventListener("webglcontextlost", off);
    var move = function (e) { var b = main.getBoundingClientRect(); M = [(e.clientX - b.left) / b.width, 1 - (e.clientY - b.top) / b.height]; };
    main.addEventListener("pointermove", move, { passive: true }); main.addEventListener("pointerdown", function (e) { move(e); kick = Math.min(3, kick + 1); }, { passive: true });
    main.addEventListener("input", function () { kick = Math.min(2.5, kick + .7); });
    if (!still()) requestAnimationFrame(loop); else addEventListener("resize", function f() { if (!cv.isConnected) removeEventListener("resize", f); else paint(performance.now()); });
    return { day: day, kick: function () { kick = 3; } };
  }

  /* ---- start ---- */
  function mount(main, o) {
    o = o || {};
    var W = water(main), H = document.documentElement, tc = document.querySelector('meta[name="theme-color"]');
    function look() {
      var d = isDay(), m = mode(); main.classList.toggle("lt", d); H.classList.add("lg-on"); H.classList.toggle("lg-day", d);
      if (tc) { if (window.GID_LOGIN.tc == null) window.GID_LOGIN.tc = tc.content; tc.content = d ? "#eaf7e8" : "#06180f"; }
      main.querySelectorAll("[data-lgmode]").forEach(function (b) { var on = b.dataset.lgmode === m; b.classList.toggle("on", on); b.setAttribute("aria-checked", on ? "true" : "false"); });
      main.querySelectorAll(".lg-mi").forEach(function (x) { x.innerHTML = svg(m); });
      W.day(d);
    }
    var menus = function (open, box) { main.querySelectorAll(".lg-md").forEach(function (x) { var on = open && x === box; x.querySelector(".lg-mn").hidden = !on; x.querySelector(".lg-mb").setAttribute("aria-expanded", on ? "true" : "false"); }); };
    main.addEventListener("click", function (e) {
      var b = e.target.closest("[data-lgmenu],[data-lgmode],[data-lgback]");
      if (b && b.hasAttribute("data-lgmenu")) { menus(b.getAttribute("aria-expanded") !== "true", b.closest(".lg-md")); return; }
      menus(false);
      if (b && b.dataset.lgmode) { try { localStorage.setItem(LS, b.dataset.lgmode); } catch (x) { /* ignore */ } if (document.startViewTransition && !still()) document.startViewTransition(look); else look(); return; }
      if (b && b.hasAttribute("data-lgback")) { var f = b.closest("form"), er = f.querySelector(".gate-err"); if (er) er.textContent = ""; step(f, Math.max(0, at(f) - 1), true); }
    });
    main.addEventListener("keydown", function (e) { if (e.key === "Escape") menus(false); });
    // EN / Khmer: slide the knob (a tap only shows that it slides; the keyboard uses the arrow keys or Space)
    var s = main.querySelector(".lg-lang");
    if (s) {
      var km = s.getAttribute("aria-checked") === "true", knob = s.querySelector("i"), x0 = null, way = 0, travel = 52;
      var pick = function (v) {
        if (v === km) return; km = v; s.setAttribute("aria-checked", v ? "true" : "false"); s.querySelectorAll("span").forEach(function (x, i) { x.classList.toggle("on", (i === 1) === v); });
        setTimeout(function () { if (o.onLang) o.onLang(v ? "km" : "en"); }, still() ? 0 : 230);
      };
      s.addEventListener("pointerdown", function (e) { if (e.button) return; x0 = e.clientX; way = 0; travel = s.clientWidth - knob.offsetWidth - 6; try { s.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } });
      s.addEventListener("pointermove", function (e) { if (x0 == null) return; way = e.clientX - x0; if (Math.abs(way) > 3) s.classList.add("drag"); knob.style.transform = "translateX(" + Math.max(0, Math.min(travel, (km ? travel : 0) + way)) + "px)"; });
      var end = function () { if (x0 == null) return; x0 = null; s.classList.remove("drag"); void knob.offsetWidth; knob.style.transform = "";
        if (Math.abs(way) >= Math.min(18, travel * .4) && (way > 0) !== km) pick(way > 0); else if (Math.abs(way) < 4) { s.classList.remove("hint"); void s.offsetWidth; s.classList.add("hint"); } };
      s.addEventListener("pointerup", end); s.addEventListener("pointercancel", function () { way = 9; end(); });
      s.addEventListener("keydown", function (e) { if (e.key === "ArrowRight") { e.preventDefault(); pick(true); } else if (e.key === "ArrowLeft") { e.preventDefault(); pick(false); } else if (e.key === " " || e.key === "Enter") { e.preventDefault(); pick(!km); } });
    }
    look();
    var min = setInterval(function () { if (!main.isConnected) { clearInterval(min); return; } if (mode() === "auto" && main.classList.contains("lt") !== isDay()) look(); }, 30000);
  }
  // the person is in (or another start screen shows): give the page its own colours back
  function leave() { document.documentElement.classList.remove("lg-on", "lg-day"); var tc = document.querySelector('meta[name="theme-color"]'); if (tc && window.GID_LOGIN.tc != null) { tc.content = window.GID_LOGIN.tc; window.GID_LOGIN.tc = null; } }
  window.GID_LOGIN = { shell: shell, mount: mount, step: step, at: at, whoRow: whoRow, menu: menu, lang: lang, leave: leave, tc: null };
})();
