// GID Management System - help videos
// One list of the help chapters and a simple full-screen player, used by the sign-in screen
// (chapters 2 and 3 only) and by the Help videos page inside the app (all chapters).
// The videos are small MP4 files in the help/ folder (English voice, Khmer subtitles burnt in).
(function () {
  var C = [
    [1, "What is GID", "all", "What-is-GID"],
    [2, "Create your account and sign in", "all", "Create-account-and-sign-in"],
    [3, "Telegram alerts", "all", "Telegram-alerts"],
    [4, "Find your way", "all", "Find-your-way"],
    [5, "Leave, overtime and schedule", "all", "Leave-overtime-schedule"],
    [6, "Morning report", "site", "Morning-report"],
    [7, "End of day report", "site", "End-of-day-report"],
    [8, "Overtime, no signal, edit a report", "site", "Overtime-offline-edit"],
    [9, "Material request and delivery", "site", "Material-request-delivery"],
    [10, "Your tasks", "site", "Your-tasks"],
    [11, "Design daily work", "design", "Design-daily-work"],
    [12, "Drawings: upload and review", "design", "Drawings-upload-review"],
    [13, "Tasks for designers", "design", "Tasks-for-designers"],
    [14, "Approvals for PMs", "pm", "Approvals-for-PMs"],
    [15, "Review site and design reports", "pm", "Review-reports"],
    [16, "Give tasks and follow progress", "pm", "Give-tasks"],
    [17, "Your project page", "pm", "Your-project-page"],
    [18, "Update progress", "site", "Update-progress-site"],
    [19, "Progress for PM and QS", "pm", "Progress-PM-QS"],
    [20, "Schedule", "all", "Schedule"],
    [21, "Designers: tasks then daily report", "design", "Designer-tasks-daily"],
    [22, "Bidding org charts", "bid", "Bidding-org-charts"]
  ];
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var V = function () { return window.GID_VERSION || "1"; };
  var chapters = C.map(function (c) {
    var f = "help/GID-Help-" + pad(c[0]) + "-" + c[3];
    return { no: c[0], title: c[1], team: c[2], src: f + ".mp4?v=" + V(), poster: f + ".jpg?v=" + V() };
  });
  var TEAMS = { all: "Everyone", site: "Site engineers", design: "Designers", pm: "Project managers", bid: "QS, Document Controller and MD" };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]; }); };

  // Full-screen player with the chapter list beside it (below on phones).
  function open(nos, startNo) {
    var list = chapters.filter(function (c) { return !nos || nos.indexOf(c.no) >= 0; });
    if (!list.length) return;
    var cur = list.filter(function (c) { return c.no === startNo; })[0] || list[0];
    close();
    var box = document.createElement("div");
    box.className = "hv-box"; box.id = "hv-box";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Help video");
    box.innerHTML = '<div class="hv-in"><div class="hv-top"><b id="hv-title"></b><button type="button" class="hv-x" aria-label="Close">×</button></div>' +
      '<video id="hv-video" controls playsinline preload="metadata"></video>' +
      (list.length > 1 ? '<div class="hv-list">' + list.map(function (c) {
        return '<button type="button" class="hv-item" data-no="' + c.no + '"><span class="hv-no">' + c.no + '</span><span>' + esc(c.title) + '</span></button>';
      }).join("") + "</div>" : "") +
      '<p class="hv-note">English voice · Khmer subtitles</p></div>';
    document.body.appendChild(box);
    var video = box.querySelector("video");
    function play(c, auto) {
      cur = c;
      box.querySelector("#hv-title").textContent = "Chapter " + c.no + " · " + c.title;
      video.poster = c.poster; video.src = c.src;
      [].forEach.call(box.querySelectorAll(".hv-item"), function (b) { b.classList.toggle("on", +b.dataset.no === c.no); });
      if (auto) { var p = video.play(); if (p && p.catch) p.catch(function () { /* the person presses play */ }); }
    }
    video.addEventListener("ended", function () {
      var i = list.indexOf(cur);
      if (i >= 0 && i < list.length - 1) play(list[i + 1], true);
    });
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.closest(".hv-x")) { close(); return; }
      var it = e.target.closest(".hv-item"); if (it) play(list.filter(function (c) { return c.no === +it.dataset.no; })[0], true);
    });
    box._key = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", box._key);
    play(cur, true);
    box.querySelector(".hv-x").focus();
  }
  function close() {
    var b = document.getElementById("hv-box"); if (!b) return;
    var v = b.querySelector("video"); if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
    document.removeEventListener("keydown", b._key);
    b.remove();
  }
  window.GID_HELP = { chapters: chapters, teams: TEAMS, open: open, close: close };
})();
