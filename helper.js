// GID helper (v143): answers staff questions in Khmer and English. No AI and no outside service: it looks for words in the
// question, picks a topic and writes a fixed answer, filled with what this person may already see in the app.
// It only reads. The one thing it can send is a chat message ("Ask a person"), and only after the person presses Send.
// app.js gives it `ctx` (see helperCtx there): the data and the permission rules stay in app.js.
// Every text is [Khmer, English]. To correct an answer, change it here.
(function (root) {
  "use strict";
  const KM = /[\u1780-\u17ff]/;
  const L = (t, l) => (Array.isArray(t) ? t[l === "km" ? 0 : 1] : t);

  // ---------- understanding ----------
  // Same-looking Khmer spellings become one; hidden spaces go. Khmer is compared without spaces (speech-to-text adds its own).
  const norm = (s) => String(s || "").toLowerCase().normalize("NFC").replace(/[\u200b-\u200d\ufeff]/g, "").replace(/្ដ/g, "្ត").replace(/[’‘]/g, "'");
  function near(a, b) { // one typing mistake is fine in words of 5 letters or more
    if (a === b) return true; if (b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  }
  function has(q, w) {
    w = norm(w); if (KM.test(w)) return q.km.includes(w.replace(/\s/g, ""));
    return w.includes(" ") ? q.en.includes(" " + w) : q.tok.some((t) => near(t, w) || t === w + "s");
  }
  // [topic, [words, points]...] The topic with the most points wins; under 2 points = not understood.
  const TOPICS = {
    safety: [["គ្រោះថ្នាក់", 5], ["របួស", 5], ["ធ្លាក់ពី", 4], ["សុវត្ថិភាព", 3], ["accident", 5], ["injured", 5], ["injury", 5], ["hurt", 5], ["unsafe", 4], ["danger", 4], ["safety", 3]],
    late: [["មិនទាន់ផ្ញើ", 5], ["មិនទាន់បានផ្ញើ", 5], ["អត់ទាន់ផ្ញើ", 5], ["អត់ទាន់បានផ្ញើ", 5], ["អ្នកណាមិនទាន់", 4], ["នរណាមិនទាន់", 4], ["hasn't sent", 5], ["hasnt sent", 5], ["not sent", 5], ["haven't sent", 5], ["didn't send", 5], ["missing report", 5], ["who is late", 5], ["late report", 4]],
    morning: [["របាយការណ៍ពេលព្រឹក", 5], ["របាយការណ៍ព្រឹក", 5], ["ពេលព្រឹក", 2], ["morning report", 5], ["morning", 2]],
    eod: [["ចុងថ្ងៃ", 5], ["របាយការណ៍ល្ងាច", 5], ["ពេលល្ងាច", 2], ["end of day", 5], ["evening report", 5], ["eod", 5]],
    report: [["របាយការណ៍", 2], ["report", 2], ["ការងារប្រចាំថ្ងៃ", 4], ["daily work", 5]],
    hol: [["ថ្ងៃឈប់សម្រាក", 4], ["ថ្ងៃបុណ្យ", 4], ["បុណ្យ", 3], ["holiday", 4]],
    leave: [["សុំច្បាប់", 5], ["ច្បាប់", 4], ["សុំឈប់", 4], ["សុំសម្រាក", 4], ["ឈឺ", 3], ["day off", 4], ["days off", 4], ["time off", 4], ["leave", 4], ["sick", 3], ["vacation", 4]],
    ot: [["ថែមម៉ោង", 5], ["បន្ថែមម៉ោង", 5], ["ម៉ោងបន្ថែម", 5], ["overtime", 5], ["ot", 4], ["extra hours", 4]],
    approve: [["រង់ចាំខ្ញុំ", 5], ["ខ្ញុំត្រូវអនុម័ត", 6], ["ត្រូវអនុម័ត", 5], ["to approve", 5], ["waiting for me", 5], ["waiting for my", 5], ["my approval", 5]],
    status: [["សំណើរបស់ខ្ញុំ", 5], ["អនុម័តហើយ", 5], ["អនុម័តនៅ", 4], ["ដល់ណាហើយ", 4], ["my request", 5], ["request status", 5], ["status", 3], ["approved yet", 5], ["been approved", 5], ["approved", 3]],
    price: [["តម្លៃ", 5], ["ថ្លៃ", 5], ["price", 5], ["cost", 4], ["how much is", 3], ["how much does", 3]],
    stock: [["ស្តុក", 4], ["នៅសល់", 4], ["សល់ប៉ុន្មាន", 4], ["ប៉ុន្មាន", 1], ["stock", 4], ["left", 3], ["available", 3], ["how many", 2], ["how much", 1], ["do we have", 3]],
    mat: [["សម្ភារៈ", 3], ["ស្នើសុំសម្ភារៈ", 3], ["ត្រូវការទិញ", 4], ["ខ្វះ", 3], ["material", 4], ["order", 3], ["need", 2], ["request", 1], ["ស្នើ", 1], ["ត្រូវការ", 2]],
    tasks: [["ការងារ", 3], ["កិច្ចការ", 4], ["ត្រូវធ្វើអ្វី", 4], ["ត្រូវធ្វើអី", 4], ["ធ្វើអី", 2], ["ថ្ងៃនេះ", 1], ["task", 4], ["tasks", 4], ["to do", 3], ["todo", 4], ["my work", 4], ["work today", 4]],
    video: [["វីដេអូ", 5], ["របៀបប្រើ", 4], ["ជំនួយ", 3], ["video", 5], ["how to use", 4], ["tutorial", 4], ["training", 3]],
    telegram: [["តេឡេក្រាម", 5], ["តេលេក្រាម", 5], ["telegram", 5], ["notification", 4]],
    person: [["សួរបុគ្គលិកពិត", 6], ["និយាយជាមួយមនុស្ស", 5], ["ask a person", 6], ["real person", 5], ["human", 4], ["talk to someone", 5]],
    tired: [["ហត់", 3], ["អស់កម្លាំង", 4], ["ពិបាកចិត្ត", 4], ["ស្ត្រេស", 4], ["tired", 4], ["stressed", 4], ["sad", 4]],
    thanks: [["អរគុណ", 3], ["thank", 3], ["thanks", 3]],
    who: [["អ្នកជានរណា", 5], ["ជាអ្នកណា", 4], ["ជួយអ្វីបាន", 4], ["who are you", 5], ["what can you do", 5], ["are you a bot", 5], ["robot", 4]],
    hello: [["សួស្តី", 2], ["ជំរាបសួរ", 2], ["ជម្រាបសួរ", 2], ["សុខសប្បាយ", 2], ["hello", 2], ["hi", 2], ["hey", 2], ["good morning", 3], ["good afternoon", 3], ["how are you", 3]]
  };
  // Material words people say → the words used in the (English) stock list
  const MATS = [["ស៊ីម៉ង់", "cement"], ["ដែក", "rebar", "steel"], ["ខ្សាច់", "sand"], ["ឥដ្ឋ", "brick"], ["ថ្នាំលាប", "paint"], ["ទុយោ", "pipe"], ["ខ្សែភ្លើង", "cable", "wire"],
    ["អំពូល", "downlight", "lamp"], ["វីស", "screw"], ["កាមេរ៉ា", "camera"], ["កុងតាក់", "switch"], ["ហ្គីប", "gypsum"], ["ពិដាន", "ceiling"]];
  const words = (s) => norm(s).match(/[a-z]{3,}/g) || [];
  function think(text, ui, items) {
    const s = norm(text), lang = KM.test(s) ? "km" : /[a-z]/.test(s) ? "en" : ui, tok = s.match(/[a-z']+/g) || [];
    const q = { km: s.replace(/[\s.,!?។៕]/g, ""), en: " " + tok.join(" ") + " ", tok };
    const mats = MATS.filter((m) => m.some((w) => has(q, w))), want = [].concat(...mats.map((m) => m.slice(1)));
    const found = (items || []).filter((it) => { const ws = words(it.name); return want.some((w) => ws.some((x) => x === w || x === w + "s")); }).map((it) => it.id);
    const mat = mats.length > 0;
    const score = Object.keys(TOPICS).map((id) => { let n = 0; for (const [w, p] of TOPICS[id]) if (has(q, w)) n += p;
      if (mat && (id === "stock" || id === "price")) n += 2; if (mat && id === "mat" && n) n += 3; return [id, n]; }).sort((a, b) => b[1] - a[1]);
    return { id: score[0][1] < 2 ? "miss" : score[0][0], lang, items: found, mat };
  }

  // ---------- answers ----------
  const ASK = {
    tasks: ["ថ្ងៃនេះខ្ញុំមានការងារអ្វីខ្លះ?", "What are my tasks today?"], late: ["អ្នកណាមិនទាន់ផ្ញើរបាយការណ៍?", "Who hasn't sent a report?"],
    leave: ["តើសុំច្បាប់យ៉ាងម៉េច?", "How do I request leave?"], stock: ["ស្តុកនៅសល់ប៉ុន្មាន?", "What is left in stock?"],
    morning: ["ធ្វើរបាយការណ៍ពេលព្រឹកយ៉ាងម៉េច?", "How do I send a morning report?"], eod: ["ធ្វើរបាយការណ៍ចុងថ្ងៃយ៉ាងម៉េច?", "How do I send an end of day report?"],
    report: ["ផ្ញើការងារប្រចាំថ្ងៃយ៉ាងម៉េច?", "How do I send my daily work?"], ot: ["តើស្នើថែមម៉ោងយ៉ាងម៉េច?", "How do I request overtime?"],
    mat: ["តើស្នើសុំសម្ភារៈយ៉ាងម៉េច?", "How do I request materials?"], hol: ["ថ្ងៃឈប់សម្រាកបន្ទាប់ថ្ងៃណា?", "When is the next public holiday?"],
    status: ["សំណើរបស់ខ្ញុំដល់ណាហើយ?", "What is the status of my request?"], approve: ["តើខ្ញុំត្រូវអនុម័តអ្វីខ្លះ?", "What do I need to approve?"]
  };
  const ask = (k) => ({ k: "ask", v: k, t: ASK[k] });
  const goto = (v, km, en) => ({ k: "go", v, t: ["បើក " + km, "Open " + en] });
  const form = (v, km, en) => ({ k: "form", v, t: [km, en] });
  const video = (v, km, en) => ({ k: "video", v, t: ["វីដេអូ៖ " + km, "Video: " + en] });
  const PERSON = { k: "person", t: ["សួរបុគ្គលិកពិត", "Ask a person"] };
  const DAILY = goto("daily", "របាយការណ៍ប្រចាំថ្ងៃ", "Daily reports"), REQ = goto("requests", "សំណើ", "Requests");
  const NOPE = (km, en) => ({ t: ["សុំទោសបង " + km, "Sorry, " + en], b: [PERSON] });
  const MAX = 8;
  const cut = (rows) => rows.length > MAX ? rows.slice(0, MAX).concat([[["… និង " + (rows.length - MAX) + " ទៀត", "… and " + (rows.length - MAX) + " more"], ""]]) : rows;

  const ANSWER = {
    safety: (c) => ({ t: ["សូមប្រយ័ត្នបង! បើមានអ្នករបួស សូមហៅសង្គ្រោះបន្ទាន់ 119 ជាមុនសិន។\nបន្ទាប់មក ឃាត់ការងារនៅកន្លែងនោះ ហើយប្រាប់ប្រធានគម្រោងភ្លាម។ ពេលមានសុវត្ថិភាពហើយ សូមកត់ត្រាក្នុងទំព័រ សុវត្ថិភាព។",
      "Please stay safe! If someone is hurt, call an ambulance on 119 first.\nThen stop work in that area and tell the project manager straight away. Once everyone is safe, record it on the Safety page."], b: c.sees("safety") ? [goto("safety", "សុវត្ថិភាព", "Safety")] : [] }),
    late: (c) => {
      const r = c.sees("daily") ? c.missing() : null;
      if (!r) return NOPE("តួនាទីរបស់បងមើលរបាយការណ៍អ្នកដទៃមិនបានទេ។", "your role can't see other people's reports.");
      if (!r.total) return { t: ["មិនមានវិស្វករការដ្ឋានណាត្រូវផ្ញើរបាយការណ៍ ក្នុងគម្រោងដែលបងមើលឃើញទេ។", "No site engineers are due to report in the projects you can see."], b: [DAILY] };
      if (!r.rows.length) return { t: ["ល្អណាស់! គ្រប់គ្នាបានផ្ញើរបាយការណ៍ដែលដល់ម៉ោងហើយ។", "Great news! Everyone has sent the reports that are open so far."], b: [DAILY] };
      return { t: ["មាន " + r.rows.length + " នាក់មិនទាន់ផ្ញើរបាយការណ៍ការដ្ឋានថ្ងៃនេះទេបង៖", (r.rows.length === 1 ? "1 person hasn't" : r.rows.length + " people haven't") + " sent a site report today:"], li: cut(r.rows), b: [DAILY] };
    },
    morning: (c) => c.kind === "design" ? ANSWER.report(c) : { t: ["ងាយៗទេបង៖\n1. ពេលនៅការដ្ឋាន (ក្នុងចម្ងាយ 200 ម៉ែត្រ) បើក របាយការណ៍ប្រចាំថ្ងៃ\n2. ជ្រើស របាយការណ៍ពេលព្រឹក\n3. បំពេញព័ត៌មាន រួចចុច ផ្ញើ\n\nសូមផ្ញើមុនម៉ោង " + c.t.late + " ព្រឹក កុំឱ្យយឺត។",
      "Easy:\n1. While you're at the site (within 200 m), open Daily reports\n2. Choose the Morning report\n3. Fill it in and press Send\n\nPlease send it before " + c.t.late + " so it isn't marked late."], b: (c.siteReport ? [form("site", "សរសេររបាយការណ៍ឥឡូវនេះ", "Write the report now")] : [DAILY]).concat([video(6, "របាយការណ៍ពេលព្រឹក", "Morning report")]) },
    eod: (c) => c.kind === "design" ? ANSWER.report(c) : { t: ["មុនចេញពីការដ្ឋាន បង៖\n1. បើក របាយការណ៍ប្រចាំថ្ងៃ (ចាប់ពីម៉ោង " + c.t.eod + ")\n2. ជ្រើស របាយការណ៍ចុងថ្ងៃ\n3. សរសេរការងារដែលបានធ្វើ ហើយដាក់រូបថត (ត្រូវតែមាន)\n4. ចុច ផ្ញើ\n\nអត់មានអ៊ីនធឺណិតក៏មិនអីដែរ កម្មវិធីនឹងផ្ញើពេលមានសេវាវិញ។",
      "Before you leave the site:\n1. Open Daily reports (from " + c.t.eod + ")\n2. Choose the End of day report\n3. Write the work done and add photos (required)\n4. Press Send\n\nNo internet? That's fine. The app sends it when the signal is back."], b: (c.siteReport ? [form("site", "សរសេររបាយការណ៍ឥឡូវនេះ", "Write the report now")] : [DAILY]).concat([video(7, "របាយការណ៍ចុងថ្ងៃ", "End of day report")]) },
    report: (c) => c.kind === "design"
      ? { t: ["ផ្ញើការងារប្រចាំថ្ងៃរបស់បង៖\n1. បើក ការងារប្រចាំថ្ងៃរបស់ខ្ញុំ\n2. ដាក់ម៉ោង និងវឌ្ឍនភាពនៃការងារនីមួយៗ\n3. ចុច ផ្ញើ", "To send your daily work:\n1. Open My daily work\n2. Add the hours and progress for each task\n3. Press Send"], b: [form("design", "បើក ការងារប្រចាំថ្ងៃរបស់ខ្ញុំ", "Open My daily work"), video(11, "ការងាររចនាប្រចាំថ្ងៃ", "Design daily work")] }
      : { t: ["ចង់ដឹងពីរបាយការណ៍មួយណាដែរបង?", "Which report would you like help with?"], b: [ask("morning"), ask("eod")].concat(c.lead ? [ask("late")] : []) },
    hol: (c) => { const li = c.holidays(); return li.length ? { t: ["ថ្ងៃឈប់សម្រាកសាធារណៈ ជិតមកដល់៖", "The next public holidays are:"], li, end: ["បុណ្យតាមច័ន្ទគតិអាចប្តូរថ្ងៃ។ HR នឹងកែតាមការប្រកាស។", "Lunar dates can move. HR updates them when they are announced."], b: [goto("schedule", "កាលវិភាគ", "Schedule")] }
      : { t: ["មិនទាន់មានថ្ងៃឈប់សម្រាកបន្ទាប់ក្នុងបញ្ជីទេ។ សូមសួរ HR។", "There are no more holidays on the list yet. Please ask HR."], b: [PERSON] }; },
    leave: () => ({ t: ["បានបង! សុំច្បាប់ធ្វើដូច្នេះ៖\n1. បើក សំណើ → សំណើថ្មី\n2. ជ្រើស ច្បាប់ឈប់សម្រាក\n3. ដាក់មូលហេតុ ចំនួនថ្ងៃ និងថ្ងៃដំបូង រួចផ្ញើ\n\nប្រធានផ្ទាល់របស់បងអនុម័តមុន បន្ទាប់មក HR។ បើបងមិនស្រួលខ្លួន សូមឆាប់ជាសះស្បើយ!",
      "Of course! To request leave:\n1. Open Requests → New request\n2. Choose Leave\n3. Add the reason, number of days and first day, then submit\n\nYour line manager approves first, then HR. If you're unwell, get better soon!"], b: [form("Leave", "សរសេរសំណើច្បាប់", "Write a leave request"), video(5, "ច្បាប់ និងថែមម៉ោង", "Leave and overtime")] }),
    ot: (c) => ({ t: ["ស្នើថែមម៉ោង៖\n1. បើក សំណើ → សំណើថ្មី\n2. ជ្រើស ថែមម៉ោង\n3. បំពេញព័ត៌មាន រួចផ្ញើ" + (c.siteReport ? "\n\nរបាយការណ៍ថែមម៉ោងនៅការដ្ឋាន អាចផ្ញើបានចាប់ពីម៉ោង " + c.t.ot + "។" : "") + "\n\nអរគុណចំពោះការខិតខំរបស់បង!",
      "To request overtime:\n1. Open Requests → New request\n2. Choose Overtime\n3. Fill it in, then submit" + (c.siteReport ? "\n\nThe site overtime report can be sent from " + c.t.ot + "." : "") + "\n\nThank you for the extra effort!"], b: [form("Overtime", "សរសេរសំណើថែមម៉ោង", "Write an overtime request"), video(8, "ថែមម៉ោង", "Overtime")] }),
    approve: (c) => { const li = c.approvals(); return li.length ? { t: ["មានសំណើ " + li.length + " កំពុងរង់ចាំបងអនុម័ត៖", (li.length === 1 ? "1 request is" : li.length + " requests are") + " waiting for you:"], li: cut(li), b: [REQ] }
      : { t: ["មិនមានសំណើណារង់ចាំបងទេ។ ល្អណាស់!", "Nothing is waiting for your approval. All clear!"] }; },
    status: (c) => { const li = c.requests(); return li.length ? { t: ["សំណើថ្មីៗរបស់បង៖", "Your latest requests:"], li, b: [REQ] }
      : { t: ["បងមិនទាន់មានសំណើទេ។ ចង់ធ្វើសំណើថ្មីមែនទេ?", "You haven't made any requests yet. Would you like to start one?"], b: [ask("leave"), ask("mat")] }; },
    price: (c, r) => {
      if (!c.sees("stock") || c.noPrices) return NOPE("តួនាទីរបស់បងមើលតម្លៃមិនបានទេ។ ប្រធានគម្រោង ឬ QS អាចជួយបាន។", "prices are hidden for your role. Your project manager or QS can help.");
      if (!r.items.length) return r.mat ? NOLIST() : { t: ["ចង់ដឹងតម្លៃសម្ភារៈអ្វីដែរបង? សូមសរសេរឈ្មោះ ឧទាហរណ៍៖ «តម្លៃទុយោ»។", "Which material? Please type its name, for example \"pipe price\"."], b: [goto("stock", "ស្តុក", "Stock")] };
      return { t: ["តម្លៃក្នុងបញ្ជីស្តុក៖", "Prices in the stock list:"], li: cut(c.stock(r.items).map((x) => [x.name, x.price])), b: [goto("stock", "ស្តុក", "Stock")] };
    },
    stock: (c, r) => {
      if (!c.sees("stock")) return NOPE("តួនាទីរបស់បងមើលស្តុកមិនបានទេ។", "your role can't see stock.");
      const all = c.stock();
      if (!all.length) return { t: ["ក្នុង GID មិនទាន់មានកត់ត្រាស្តុកទេ។", "No stock has been recorded in GID yet."], b: [PERSON] };
      if (r.mat && !r.items.length) return NOLIST();
      const row = (x) => [x.name, x.out ? ["អស់ស្តុក", "Out of stock"] : [x.qty + (x.low ? " · ជិតអស់" : ""), x.qty + (x.low ? " · low" : "")], x.low || x.out];
      if (r.items.length) return { t: ["ក្នុងស្តុកឥឡូវនេះ៖", "In stock right now:"], li: cut(c.stock(r.items).map(row)), b: [form("Material", "ស្នើសុំសម្ភារៈ", "Request materials"), goto("stock", "ស្តុក", "Stock")] };
      const low = all.filter((x) => x.low || x.out);
      return { t: low.length ? ["មានសម្ភារៈ " + all.length + " មុខក្នុងបញ្ជី។ ទាំងនេះជិតអស់ ឬអស់ហើយ៖", all.length + " items are on the list. These are low or out:"] : ["មានសម្ភារៈ " + all.length + " មុខក្នុងបញ្ជី ហើយគ្មានអ្វីជិតអស់ទេ។", all.length + " items are on the list and none are low."], li: cut(low.map(row)),
        end: ["សរសេរឈ្មោះសម្ភារៈ ដើម្បីមើលចំនួន ឧទាហរណ៍៖ «ទុយោនៅសល់ប៉ុន្មាន»។", "Type an item to see its amount, for example \"how much pipe is left\"."], b: [goto("stock", "ស្តុក", "Stock")] };
    },
    mat: (c) => ({ t: ["ស្នើសុំសម្ភារៈ៖\n1. បើក សំណើ → សំណើថ្មី\n2. ជ្រើស សម្ភារៈ\n3. ដាក់ឈ្មោះ និងចំនួន រួចផ្ញើ\n\nប្រធានគម្រោងពិនិត្យមុន បន្ទាប់មក QS។ ចាប់ពី " + c.t.limit + " ដុល្លារឡើងទៅ MD ត្រូវអនុម័តដែរ។",
      "To request materials:\n1. Open Requests → New request\n2. Choose Material\n3. Add the items and amounts, then submit\n\nThe project manager checks it first, then QS. From USD " + c.t.limit + " up, the MD approves too."], b: [form("Material", "សរសេរសំណើសម្ភារៈ", "Write a material request"), video(9, "សំណើសម្ភារៈ", "Material request")] }),
    tasks: (c) => { const li = c.tasks(); return li.length ? { t: ["បងមានការងារ " + li.length + " ដែលមិនទាន់រួច៖", "You have " + li.length + " open " + (li.length === 1 ? "task:" : "tasks:")], li: cut(li), end: ["ធ្វើមួយៗទៅបង ខ្ញុំជឿជាក់លើបង!", "One at a time. You've got this!"], b: [goto("home", "ការងាររបស់ខ្ញុំ", "My work")] }
      : { t: ["បងមិនមានការងារដែលនៅសល់ទេ។ ធ្វើបានល្អណាស់!", "You have no open tasks. Well done!"], b: [goto("home", "ការងាររបស់ខ្ញុំ", "My work")] }; },
    video: (c) => ({ t: ["មើលវីដេអូខ្លីៗទាំងនេះបានបង (សំឡេងអង់គ្លេស អក្សររត់ខ្មែរ)៖", "These short videos can help (English voice, Khmer subtitles):"], b: [video(4, "ស្គាល់កម្មវិធី", "Find your way"), c.kind === "design" ? video(11, "ការងាររចនាប្រចាំថ្ងៃ", "Design daily work") : c.lead ? video(14, "ការអនុម័តសម្រាប់ PM", "Approvals for PMs") : video(10, "ការងាររបស់បង", "Your tasks"), goto("help", "វីដេអូជំនួយទាំងអស់", "all help videos")] }),
    telegram: () => ({ t: ["ដើម្បីទទួលដំណឹងតាម Telegram បងត្រូវភ្ជាប់គណនីម្តង។ វីដេអូនេះបង្ហាញគ្រប់ជំហាន។", "To get alerts on Telegram, link your account once. This video shows every step."], b: [video(3, "ដំណឹងតាម Telegram", "Telegram alerts")] }),
    tired: () => ({ t: ["យល់ចិត្តបងណាស់។ សម្រាកបន្តិច ផឹកទឹក ហើយដកដង្ហើមវែងៗ។ បើការងារច្រើនពេក សូមប្រាប់ប្រធានផ្ទាល់ កុំទ្រាំម្នាក់ឯង។", "That sounds hard. Take a short break, drink some water and breathe. If there's too much work, tell your line manager. Don't carry it alone."], b: [ask("tasks"), ask("leave")] }),
    thanks: () => ({ t: ["មិនអីទេបង! មានអ្វីទៀត សួរខ្ញុំបានគ្រប់ពេល។", "You're welcome! Ask me anytime."] }),
    who: () => ({ t: ["ខ្ញុំជាជំនួយការស្វ័យប្រវត្តិរបស់ GID មិនមែនមនុស្សពិតទេ។ ខ្ញុំជួយរឿងការងារ របាយការណ៍ សំណើ ច្បាប់ សម្ភារៈ ស្តុក និងថ្ងៃឈប់សម្រាក។", "I'm GID's automatic helper, not a real person. I can help with tasks, reports, requests, leave, materials, stock and holidays."], b: [ask("tasks"), ask("leave"), ask("hol")] }),
    hello: (c) => ({ t: ["សួស្តីបង" + c.name[0] + "! រីករាយដែលបានជួប។ ថ្ងៃនេះឱ្យខ្ញុំជួយអ្វីដែរ?", "Hi " + c.name[1] + "! Good to see you. What can I help with today?"] }),
    miss: () => ({ t: ["សុំទោសបង ខ្ញុំមិនទាន់យល់សំណួរនេះទេ។ សាកចុចមួយខាងក្រោម ឬសួរបុគ្គលិកពិត។", "Sorry, I don't understand that one yet. Try one of these, or ask a person."], b: [ask("tasks"), ask("leave"), ask("mat"), PERSON] })
  };
  function NOLIST() { return { t: ["ខ្ញុំរកមិនឃើញសម្ភារៈនេះក្នុងបញ្ជីស្តុករបស់ GID ទេ។", "I can't find that item in GID's stock list."], b: [form("Material", "ស្នើសុំសម្ភារៈ", "Request materials"), PERSON] }; }

  function answer(text, ui, c) {
    const r = think(text, ui, c.sees("stock") ? c.stock() : []);
    return Object.assign({ id: r.id, lang: r.lang }, r.id === "person" ? handoff("", c) : ANSWER[r.id](c, r));
  }
  // "Ask a person": shows who gets it and the exact words; nothing goes out before the person presses Send
  function handoff(q, c) {
    const p = c.manager();
    if (!p) return { t: ["ខ្ញុំរកមិនឃើញប្រធានផ្ទាល់របស់បងទេ។ សូមជ្រើសមនុស្សម្នាក់ក្នុង ជជែក។", "I couldn't find your line manager. Please pick someone in Chat."], b: [goto("chat", "ជជែក", "Chat")] };
    if (!q) return { t: ["បានបង។ បងអាចសរសេរទៅ " + p.km + " ដោយផ្ទាល់។", "Of course. You can write to " + p.en + " directly."], b: [{ k: "chat", v: p.id, t: ["ជជែកជាមួយ " + p.km, "Chat with " + p.en] }] };
    return { t: ["ផ្ញើសារនេះទៅ " + p.km + " ក្នុង ជជែក មែនទេ?\n\n«" + q + "»", "Send this message to " + p.en + " in Chat?\n\n“" + q + "”"], b: [{ k: "send", v: p.id, q, t: ["ផ្ញើ", "Send"] }, { k: "no", t: ["មិនផ្ញើទេ", "Don't send"] }] };
  }
  const quick = (c) => (c.kind === "design" ? ["tasks", "report", "leave", "status", "ot", "hol"] : c.kind === "site" ? ["tasks", "morning", "eod", "leave", "mat", "ot", "status", "hol"] : ["tasks", "approve", "late", "status", "leave", "stock", "hol"])
    .filter((k) => (k !== "late" || c.sees("daily")) && (k !== "stock" || c.sees("stock"))).map(ask);

  // ---------- screen ----------
  const UI = {
    ph: ["សួរជាខ្មែរ ឬ English", "Ask in English or ខ្មែរ"], hint: ["ចុចមីក្រូហ្វូន ហើយនិយាយខ្មែរ។ ពិនិត្យអក្សរមុនផ្ញើ។", "Tap the microphone and speak Khmer. Check the words before you send."],
    nomic: ["ចង់និយាយមែនទេ? ប្រើមីក្រូហ្វូនលើក្តារចុចខ្មែររបស់ទូរសព្ទ។", "Want to speak? Use the microphone on your phone's Khmer keyboard."],
    listen: ["កំពុងស្តាប់… និយាយខ្មែរបាន។ ចុចម្តងទៀតដើម្បីឈប់។", "Listening… speak Khmer. Tap again to stop."], none: ["ខ្ញុំស្តាប់មិនឮច្បាស់ទេ។ សូមសាកម្តងទៀត។", "I didn't catch that. Please try again."],
    check: ["ត្រូវហើយឬនៅ? កែបាន រួចចុច ផ្ញើ។", "Is this right? Fix it if needed, then press Send."], mic: ["និយាយខ្មែរ", "Speak Khmer"], send: ["ផ្ញើ", "Send"], back: ["ត្រឡប់ទៅជជែក", "Back to chats"],
    title: ["ជំនួយការ GID", "GID helper"], sub: ["ឆ្លើយស្វ័យប្រវត្តិ", "Automatic answers"], clear: ["ចាប់ផ្តើមសារជាថ្មី", "Start again"]
  };
  // The talk stays in memory only: closed app or other person = empty again. Nothing is saved.
  const S = { user: "", msgs: [], draft: "", hint: "", noMic: false };
  let rec = null;
  const SR = () => (root.GIDNative ? null : root.SpeechRecognition || root.webkitSpeechRecognition || null); // the Android app has no speech-to-text of its own
  const stopMic = () => { const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* already off */ } };
  const bubble = (m, i, esc) => {
    if (m.me) return `<div class="cm me"><div class="cm-b"><div class="cb"><span class="hlp-t">${esc(m.me)}</span></div></div></div>`;
    const l = m.lang, li = m.li && m.li.length ? `<ul>${m.li.map((r) => `<li${r[2] ? ' class="w"' : ""}><span>${esc(L(r[0], l))}</span><span>${esc(L(r[1], l))}</span></li>`).join("")}</ul>` : "";
    return `<div class="cm"><div class="cm-b"><div class="cb hlp-b" lang="${l}"><span class="hlp-t">${esc(L(m.t, l))}</span>${li}${m.end ? `<p>${esc(L(m.end, l))}</p>` : ""}</div>${m.b && m.b.length && !m.done ? `<div class="hlp-acts">${m.b.map((b, j) => `<button type="button" class="btn small${b.k === "send" ? " primary" : ""}" data-i="${i}" data-j="${j}">${esc(L(b.t, l))}</button>`).join("")}</div>` : ""}</div></div>`;
  };
  function screen(c) {
    const l = c.lang, esc = c.esc, t = (k) => esc(L(UI[k], l));
    if (S.user !== c.user) { stopMic(); S.user = c.user; S.msgs = []; S.draft = ""; S.hint = ""; }
    if (!S.msgs.length || (S.msgs.length === 1 && S.msgs[0].id === "hello")) S.msgs = [Object.assign({ id: "hello", lang: l }, ANSWER.hello(c))];
    const mic = SR() && !S.noMic;
    return `<div class="chat-wrap has-room hlp notr"><section class="chat-room" id="hlp-room">
      <div class="cr-top"><a class="cr-back hlp-back" href="#chat" aria-label="${t("back")}">${c.svg("back")}</a><span class="hlp-av"><img src="img/logo-mark.png" alt=""></span><div class="cr-t"><b>${t("title")}</b><small>${t("sub")}</small></div>
        <button type="button" class="icon" id="hlp-clear" aria-label="${t("clear")}" title="${t("clear")}">${c.svg("reset")}</button></div>
      <div class="cr-msgs" id="hlp-msgs" role="log" aria-live="polite">${S.msgs.map((m, i) => bubble(m, i, esc)).join("")}</div>
      <div class="hlp-quick" id="hlp-quick">${quick(c).map((b) => `<button type="button" class="btn small" data-q="${b.v}">${esc(L(b.t, l))}</button>`).join("")}</div>
      <div class="cr-comp" id="hlp-comp">${mic ? `<button type="button" class="cc-clip" id="hlp-mic" aria-label="${t("mic")}" title="${t("mic")}">${c.svg("mic")}</button>` : ""}
        <div class="cc-box"><textarea id="hlp-in" rows="1" maxlength="500" placeholder="${t("ph")}" aria-label="${t("ph")}">${esc(S.draft)}</textarea></div>
        <button type="button" class="cc-send" id="hlp-send" aria-label="${t("send")}">${c.svg("mic")}${c.svg("send")}</button></div>
      <p class="hlp-hint" id="hlp-hint" aria-live="polite">${t(S.hint || (mic ? "hint" : "nomic"))}</p></section></div>`;
  }
  // after the screen is drawn. c is asked again for every question, so answers always use the newest data and rights.
  function wire(getCtx) {
    const $ = (i) => document.getElementById(i), box = $("hlp-msgs"), ta = $("hlp-in"); if (!box) return;
    const lang = () => getCtx().lang;
    const paint = () => { const b = $("hlp-msgs"); if (!b) return; const c = getCtx(); b.innerHTML = S.msgs.map((m, i) => bubble(m, i, c.esc)).join(""); b.scrollTop = b.scrollHeight; };
    const hint = (k) => { S.hint = k; const h = $("hlp-hint"); if (h) h.textContent = L(UI[k], lang()); };
    const say = (text) => { text = String(text || "").trim(); if (!text) return; const c = getCtx(), a = answer(text, c.lang, c); S.msgs.push({ me: text }, Object.assign({ q: text }, a)); if (S.msgs.length > 60) S.msgs.splice(0, S.msgs.length - 60); paint(); };
    const submit = () => { stopMic(); micOff(); const v = $("hlp-in").value; $("hlp-in").value = ""; S.draft = ""; hint(SR() && !S.noMic ? "hint" : "nomic"); say(v); };
    const micOff = () => { const m = $("hlp-mic"); if (m) m.classList.remove("on"); };
    box.scrollTop = box.scrollHeight;
    ta.addEventListener("input", () => { S.draft = ta.value; });
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
    $("hlp-send").addEventListener("click", submit);
    $("hlp-clear").addEventListener("click", () => { stopMic(); micOff(); S.msgs = [Object.assign({ id: "hello", lang: lang() }, ANSWER.hello(getCtx()))]; paint(); });
    $("hlp-quick").addEventListener("click", (e) => { const b = e.target.closest("[data-q]"); if (b) say(L(ASK[b.dataset.q], lang())); });
    box.addEventListener("click", async (e) => {
      const el = e.target.closest("[data-j]"); if (!el) return;
      const m = S.msgs[+el.dataset.i], b = m && m.b && m.b[+el.dataset.j], c = getCtx(); if (!b) return;
      if (b.k === "ask") return say(L(b.t, m.lang));
      if (b.k === "person") { S.msgs.push({ me: L(b.t, m.lang) }, Object.assign({ lang: m.lang }, handoff(m.q || "", c))); return paint(); }
      if (b.k === "no") { m.done = 1; S.msgs.push({ lang: m.lang, t: ["បានបង មិនបានផ្ញើទេ។", "OK, nothing was sent."] }); return paint(); }
      if (b.k === "send") {
        if (m.done) return; m.done = 1; paint(); const user = S.user;
        let ok = false; try { ok = await c.sendTo(b.v, b.q); } catch (x) { /* the message below says it */ }
        if (S.user !== user) return; // another person signed in meanwhile
        S.msgs.push(ok ? { lang: m.lang, t: ["បានផ្ញើហើយបង! ចម្លើយនឹងមកក្នុង ជជែក។", "Sent! The answer will come in Chat."], b: [{ k: "chat", v: b.v, t: ["បើកការជជែក", "Open the chat"] }] }
          : { lang: m.lang, t: ["សុំទោសបង ផ្ញើមិនបានទេ។ សូមពិនិត្យអ៊ីនធឺណិត រួចសាកម្តងទៀត។", "Sorry, it could not be sent. Check the internet and try again."], b: [b] });
        return paint();
      }
      c.run(b.k, b.v);
    });
    const mic = $("hlp-mic"); if (!mic) return;
    // Speech: the browser's own free speech-to-text, set to Khmer. It only fills the box; the person checks and sends.
    const noMic = () => { S.noMic = true; const x = $("hlp-mic"); if (x) x.remove(); hint("nomic"); };
    mic.addEventListener("click", () => {
      if (rec) { rec.stop(); return; }
      let r, got = "", bad = "";
      try {
        r = new (SR())(); r.lang = "km-KH"; r.interimResults = true;
        r.onresult = (e) => { if (rec !== r) return; got = [...e.results].map((x) => x[0].transcript).join(""); S.draft = got; const i = $("hlp-in"); if (i) i.value = got; };
        r.onerror = (e) => { bad = e.error; };
        r.onend = () => { if (rec !== r) return; rec = null; micOff(); if (got) hint("check"); else if (["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(bad)) noMic(); else hint("none"); const i = $("hlp-in"); if (i) i.focus(); };
        r.start(); rec = r; mic.classList.add("on"); hint("listen");
      } catch (e) { rec = null; noMic(); }
    });
    if (rec) mic.classList.add("on");
  }
  const api = { think, answer, screen, wire, stop: stopMic, ASK, L };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GID_HELPER = api;
})(typeof window !== "undefined" ? window : globalThis);
