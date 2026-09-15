/* ============================================================
   VELOCE AI — O'zbek tilidagi ovozli maslahatchi (AI agent)
   ------------------------------------------------------------
   • Ovozli kirish  : Web Speech API (SpeechRecognition)
   • Ovozli javob   : SpeechSynthesis (uz → tr → ru fallback)
   • Tahlil         : foydalanuvchi so'rovidan byudjet / kuzov turi /
                      brend / niyat (intent) ajratib olinadi
   • Agent harakati : sayt filtrlarini o'zgartiradi, modal ochadi,
                      sahifalar orasida navigatsiya qiladi
   • Kengaytirish   : VeloceAI.connectEndpoint('/api/chat') orqali
                      haqiqiy LLM (Claude API) backend proxysiga ulanadi
   ============================================================ */
(function () {
  'use strict';
  if (window.__veloceAiLoaded) return;
  window.__veloceAiLoaded = true;

  /* ---------------- SAHIFANI ANIQLASH ---------------- */
  var path = location.pathname.toLowerCase();
  var PAGE =
    path.indexOf('buy') > -1 ? 'buy' :
    path.indexOf('brands') > -1 ? 'brands' :
    path.indexOf('journal') > -1 ? 'journal' : 'home';
  var BASE = (PAGE === 'home') ? './' : '../';
  var MODE = (PAGE === 'buy') ? 'sale' : 'rent';

  var PREFS_KEY = 'veloceAiPrefs';
  var prefs = (function () {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; }
    catch (e) { return {}; }
  })();
  if (prefs.voice === undefined) prefs.voice = true;
  function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {} }

  /* ---------------- STIL ---------------- */
  var CSS = ''
    + '.vai-root{--vai-lime:#c7ff3d;--vai-bg:#0f0f0d;--vai-surface:#171714;--vai-surface2:#1f1f1b;'
    + '--vai-line:rgba(255,255,255,.10);--vai-text:#f3f2ec;--vai-muted:#949186;'
    + 'position:fixed;right:22px;bottom:22px;z-index:9000;font-family:Inter,system-ui,sans-serif;}'
    + '@media(max-width:640px){.vai-root{right:14px;bottom:14px;}}'

    /* launcher */
    + '.vai-fab{display:flex;align-items:center;gap:10px;border:none;background:none;padding:0;cursor:pointer;}'
    + '.vai-fab-label{background:var(--vai-surface);color:var(--vai-text);border:1px solid var(--vai-line);'
    + 'border-radius:100px;padding:9px 14px;font-size:13px;font-weight:600;white-space:nowrap;'
    + 'box-shadow:0 8px 24px rgba(0,0,0,.45);}'
    + '.vai-fab-label span{color:var(--vai-lime);}'
    + '@media(max-width:640px){.vai-fab-label{display:none;}}'
    + '.vai-fab-btn{position:relative;width:58px;height:58px;border-radius:50%;flex-shrink:0;'
    + 'background:linear-gradient(145deg,#c7ff3d,#8fb82c);color:#0a0a09;display:flex;align-items:center;'
    + 'justify-content:center;box-shadow:0 10px 30px rgba(199,255,61,.28);transition:transform .18s ease;}'
    + '.vai-fab:hover .vai-fab-btn{transform:scale(1.06);}'
    + '.vai-fab-btn svg{width:26px;height:26px;}'
    + '.vai-ring{position:absolute;inset:-6px;border-radius:50%;border:2px solid rgba(199,255,61,.5);'
    + 'animation:vai-pulse 2.4s ease-out infinite;}'
    + '@keyframes vai-pulse{0%{transform:scale(.85);opacity:.9}100%{transform:scale(1.25);opacity:0}}'
    + '.vai-root.open .vai-fab{display:none;}'

    /* panel */
    + '.vai-panel{display:none;width:392px;max-width:calc(100vw - 28px);height:min(640px,calc(100vh - 110px));'
    + 'background:var(--vai-bg);border:1px solid var(--vai-line);border-radius:18px;overflow:hidden;'
    + 'flex-direction:column;box-shadow:0 30px 70px rgba(0,0,0,.6);animation:vai-in .22s ease;}'
    + '.vai-root.open .vai-panel{display:flex;}'
    + '@keyframes vai-in{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}'

    /* header */
    + '.vai-head{display:flex;align-items:center;gap:11px;padding:14px 14px;border-bottom:1px solid var(--vai-line);'
    + 'background:var(--vai-surface);}'
    + '.vai-ava{width:38px;height:38px;border-radius:11px;background:linear-gradient(145deg,#c7ff3d,#8fb82c);'
    + 'display:flex;align-items:center;justify-content:center;color:#0a0a09;flex-shrink:0;}'
    + '.vai-ava svg{width:20px;height:20px;}'
    + '.vai-title{flex:1;min-width:0;}'
    + '.vai-title b{display:block;font-size:14px;color:var(--vai-text);font-weight:700;letter-spacing:.2px;}'
    + '.vai-title small{display:flex;align-items:center;gap:5px;font-size:11.5px;color:var(--vai-muted);}'
    + '.vai-dot{width:6px;height:6px;border-radius:50%;background:var(--vai-lime);}'
    + '.vai-icon-btn{width:32px;height:32px;border-radius:9px;border:1px solid var(--vai-line);background:transparent;'
    + 'color:var(--vai-muted);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:.18s;}'
    + '.vai-icon-btn:hover{color:var(--vai-lime);border-color:var(--vai-lime);}'
    + '.vai-icon-btn.on{color:var(--vai-lime);border-color:rgba(199,255,61,.45);}'
    + '.vai-icon-btn svg{width:16px;height:16px;}'

    /* tahlil paneli */
    + '.vai-analysis{display:none;gap:6px;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid var(--vai-line);'
    + 'background:var(--vai-surface2);}'
    + '.vai-analysis.show{display:flex;}'
    + '.vai-analysis .vai-alabel{width:100%;font-size:10px;letter-spacing:.9px;text-transform:uppercase;'
    + 'color:var(--vai-muted);margin-bottom:2px;}'
    + '.vai-chip{font-size:11.5px;padding:4px 9px;border-radius:100px;border:1px solid rgba(199,255,61,.35);'
    + 'color:var(--vai-lime);background:rgba(199,255,61,.08);}'
    + '.vai-chip.grey{border-color:var(--vai-line);color:var(--vai-muted);background:transparent;}'

    /* xabarlar */
    + '.vai-body{flex:1;overflow-y:auto;padding:16px 14px;display:flex;flex-direction:column;gap:12px;}'
    + '.vai-body::-webkit-scrollbar{width:6px;}'
    + '.vai-body::-webkit-scrollbar-thumb{background:rgba(255,255,255,.12);border-radius:10px;}'
    + '.vai-msg{max-width:88%;font-size:13.5px;line-height:1.55;padding:11px 13px;border-radius:14px;white-space:pre-wrap;}'
    + '.vai-msg.bot{align-self:flex-start;background:var(--vai-surface);color:var(--vai-text);'
    + 'border:1px solid var(--vai-line);border-bottom-left-radius:5px;}'
    + '.vai-msg.me{align-self:flex-end;background:var(--vai-lime);color:#0a0a09;font-weight:500;'
    + 'border-bottom-right-radius:5px;}'
    + '.vai-msg b{color:var(--vai-lime);font-weight:700;}'
    + '.vai-msg.me b{color:#0a0a09;}'
    + '.vai-typing{align-self:flex-start;display:flex;gap:4px;padding:12px 14px;background:var(--vai-surface);'
    + 'border:1px solid var(--vai-line);border-radius:14px;border-bottom-left-radius:5px;}'
    + '.vai-typing i{width:6px;height:6px;border-radius:50%;background:var(--vai-muted);animation:vai-bounce 1.3s infinite;}'
    + '.vai-typing i:nth-child(2){animation-delay:.18s}.vai-typing i:nth-child(3){animation-delay:.36s}'
    + '@keyframes vai-bounce{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-5px);opacity:1}}'

    /* mashina kartochkasi */
    + '.vai-cars{display:flex;flex-direction:column;gap:8px;align-self:flex-start;width:88%;}'
    + '.vai-car{display:flex;gap:10px;padding:8px;border:1px solid var(--vai-line);border-radius:12px;'
    + 'background:var(--vai-surface);transition:.18s;}'
    + '.vai-car:hover{border-color:rgba(199,255,61,.45);}'
    + '.vai-car img{width:74px;height:56px;object-fit:cover;border-radius:8px;flex-shrink:0;background:var(--vai-surface2);}'
    + '.vai-car-info{flex:1;min-width:0;}'
    + '.vai-car-info h5{font-size:12.5px;font-weight:600;color:var(--vai-text);margin:0 0 2px;'
    + 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    + '.vai-car-info p{font-size:11px;color:var(--vai-muted);margin:0 0 5px;}'
    + '.vai-car-row{display:flex;align-items:center;justify-content:space-between;gap:8px;}'
    + '.vai-price{font-size:12.5px;font-weight:700;color:var(--vai-lime);}'
    + '.vai-price small{color:var(--vai-muted);font-weight:500;font-size:10.5px;}'
    + '.vai-go{border:none;border-radius:6px;background:var(--vai-lime);color:#0a0a09;font-size:11px;'
    + 'font-weight:700;padding:5px 10px;cursor:pointer;}'
    + '.vai-go:hover{background:#d8ff6b;}'
    + '.vai-why{font-size:10.5px;color:var(--vai-muted);padding:0 2px;}'

    /* tavsiya tugmalari */
    + '.vai-sugg{display:flex;gap:7px;flex-wrap:wrap;padding:0 14px 10px;}'
    + '.vai-sugg button{font-size:11.5px;color:var(--vai-muted);background:var(--vai-surface);'
    + 'border:1px solid var(--vai-line);border-radius:100px;padding:6px 11px;cursor:pointer;transition:.18s;}'
    + '.vai-sugg button:hover{color:var(--vai-lime);border-color:rgba(199,255,61,.45);}'

    /* composer */
    + '.vai-foot{border-top:1px solid var(--vai-line);background:var(--vai-surface);padding:10px 12px;'
    + 'display:flex;align-items:center;gap:8px;}'
    + '.vai-input{flex:1;background:var(--vai-surface2);border:1px solid var(--vai-line);border-radius:10px;'
    + 'color:var(--vai-text);font-size:13px;font-family:inherit;padding:10px 12px;outline:none;min-width:0;}'
    + '.vai-input:focus{border-color:rgba(199,255,61,.45);}'
    + '.vai-input::placeholder{color:var(--vai-muted);}'
    + '.vai-mic,.vai-send{width:40px;height:40px;border-radius:10px;border:1px solid var(--vai-line);'
    + 'background:var(--vai-surface2);color:var(--vai-text);display:flex;align-items:center;justify-content:center;'
    + 'cursor:pointer;flex-shrink:0;transition:.18s;}'
    + '.vai-mic svg,.vai-send svg{width:18px;height:18px;}'
    + '.vai-mic:hover,.vai-send:hover{border-color:var(--vai-lime);color:var(--vai-lime);}'
    + '.vai-send{background:var(--vai-lime);color:#0a0a09;border-color:transparent;}'
    + '.vai-send:hover{background:#d8ff6b;color:#0a0a09;}'
    + '.vai-mic.rec{background:#ff6a3d;color:#fff;border-color:transparent;animation:vai-rec 1.1s infinite;}'
    + '@keyframes vai-rec{0%,100%{box-shadow:0 0 0 0 rgba(255,106,61,.55)}70%{box-shadow:0 0 0 12px rgba(255,106,61,0)}}'

    /* tinglash qatlami */
    + '.vai-listen{display:none;position:absolute;inset:0;background:rgba(10,10,9,.94);backdrop-filter:blur(6px);'
    + 'flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:28px;text-align:center;z-index:5;}'
    + '.vai-listen.show{display:flex;}'
    + '.vai-bars{display:flex;align-items:flex-end;gap:5px;height:52px;}'
    + '.vai-bars i{width:6px;border-radius:4px;background:var(--vai-lime);animation:vai-wave 1s ease-in-out infinite;}'
    + '.vai-bars i:nth-child(1){animation-delay:0s}.vai-bars i:nth-child(2){animation-delay:.12s}'
    + '.vai-bars i:nth-child(3){animation-delay:.24s}.vai-bars i:nth-child(4){animation-delay:.36s}'
    + '.vai-bars i:nth-child(5){animation-delay:.48s}'
    + '@keyframes vai-wave{0%,100%{height:12px;opacity:.5}50%{height:46px;opacity:1}}'
    + '.vai-listen h4{font-size:15px;color:var(--vai-text);font-weight:700;margin:0;}'
    + '.vai-listen p{font-size:13px;color:var(--vai-muted);margin:0;min-height:20px;max-width:280px;}'
    + '.vai-listen p.live{color:var(--vai-lime);}'
    + '.vai-stop{border:1px solid var(--vai-line);background:transparent;color:var(--vai-muted);'
    + 'border-radius:100px;padding:8px 18px;font-size:12.5px;cursor:pointer;}'
    + '.vai-stop:hover{color:var(--vai-text);border-color:var(--vai-text);}'
    + '.vai-panel{position:relative;}'

    /* saytga kirganda chiqadigan salomlashuv pufakchasi */
    + '.vai-intro{position:absolute;right:0;bottom:74px;width:300px;max-width:calc(100vw - 32px);'
    + 'background:var(--vai-surface);border:1px solid var(--vai-line);border-radius:14px;padding:12px 13px;'
    + 'box-shadow:0 18px 44px rgba(0,0,0,.55);display:none;cursor:pointer;animation:vai-in .28s ease;}'
    + '.vai-intro.show{display:block;}'
    + '.vai-root.open .vai-intro{display:none;}'
    + '.vai-intro-top{display:flex;align-items:center;gap:7px;margin-bottom:6px;}'
    + '.vai-intro-top b{font-size:12.5px;color:var(--vai-text);flex:1;}'
    + '.vai-intro-x{border:none;background:transparent;color:var(--vai-muted);font-size:17px;line-height:1;'
    + 'cursor:pointer;padding:0 2px;}'
    + '.vai-intro-x:hover{color:var(--vai-text);}'
    + '.vai-intro p{font-size:12.5px;line-height:1.55;color:var(--vai-text);margin:0 0 8px;}'
    + '.vai-intro-cta{font-size:11.5px;color:var(--vai-lime);font-weight:600;}'
    + '.vai-eq{display:flex;align-items:flex-end;gap:2px;height:13px;}'
    + '.vai-eq i{width:3px;height:4px;border-radius:2px;background:var(--vai-muted);}'
    + '.vai-eq.on i{background:var(--vai-lime);animation:vai-eq .9s ease-in-out infinite;}'
    + '.vai-eq.on i:nth-child(2){animation-delay:.15s}.vai-eq.on i:nth-child(3){animation-delay:.3s}'
    + '.vai-eq.on i:nth-child(4){animation-delay:.45s}'
    + '@keyframes vai-eq{0%,100%{height:4px}50%{height:13px}}';

  var st = document.createElement('style');
  st.id = 'vai-style';
  st.textContent = CSS;
  document.head.appendChild(st);

  /* ---------------- IKONKALAR ---------------- */
  var I = {
    spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.9 5.6L19.5 9l-5.6 1.9L12 16.5l-1.9-5.6L4.5 9l5.6-1.4L12 2z"/><path d="M18.5 14l.8 2.3 2.2.7-2.2.7-.8 2.3-.8-2.3-2.2-.7 2.2-.7.8-2.3z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>'
  };

  /* ---------------- MARKUP ---------------- */
  var root = document.createElement('div');
  root.className = 'vai-root';
  root.innerHTML = ''
    + '<button class="vai-fab" id="vaiFab" aria-label="AI maslahatchini ochish">'
    + '  <span class="vai-fab-label">Savolingiz bormi? <span>AI maslahatchi</span></span>'
    + '  <span class="vai-fab-btn"><span class="vai-ring"></span>' + I.spark + '</span>'
    + '</button>'
    + '<div class="vai-intro" id="vaiIntro" role="status">'
    + '  <div class="vai-intro-top"><span class="vai-eq" id="vaiEq"><i></i><i></i><i></i><i></i></span>'
    + '  <b>Veloce AI</b>'
    + '  <button class="vai-intro-x" id="vaiIntroX" aria-label="Yopish" title="Yopish">&times;</button></div>'
    + '  <p id="vaiIntroText"></p>'
    + '  <span class="vai-intro-cta" id="vaiIntroCta">Gaplashish uchun bosing &rarr;</span>'
    + '</div>'
    + '<div class="vai-panel" role="dialog" aria-label="Veloce AI maslahatchi">'
    + '  <div class="vai-head">'
    + '    <div class="vai-ava">' + I.spark + '</div>'
    + '    <div class="vai-title"><b>Veloce AI</b>'
    + '      <small><span class="vai-dot"></span> O\'zbek tilida ovozli maslahatchi</small></div>'
    + '    <button class="vai-icon-btn' + (prefs.voice ? ' on' : '') + '" id="vaiVoiceBtn" title="Ovozli javob" aria-label="Ovozli javobni yoqish/o\'chirish">'
    + (prefs.voice ? I.vol : I.mute) + '</button>'
    + '    <button class="vai-icon-btn" id="vaiCloseBtn" title="Yopish" aria-label="Yopish">' + I.close + '</button>'
    + '  </div>'
    + '  <div class="vai-analysis" id="vaiAnalysis"></div>'
    + '  <div class="vai-body" id="vaiBody"></div>'
    + '  <div class="vai-sugg" id="vaiSugg"></div>'
    + '  <div class="vai-foot">'
    + '    <button class="vai-mic" id="vaiMicBtn" title="Ovozli so\'rov" aria-label="Ovozli so\'rov">' + I.mic + '</button>'
    + '    <input class="vai-input" id="vaiInput" placeholder="' + (MODE === 'sale' ? 'Masalan: $300 minggacha krossover' : 'Masalan: kuniga $500 gacha sport mashina') + '" autocomplete="off">'
    + '    <button class="vai-send" id="vaiSendBtn" title="Yuborish" aria-label="Yuborish">' + I.send + '</button>'
    + '  </div>'
    + '  <div class="vai-listen" id="vaiListen">'
    + '    <div class="vai-bars"><i></i><i></i><i></i><i></i><i></i></div>'
    + '    <h4>Tinglayapman...</h4>'
    + '    <p id="vaiLive">Gapiring — so\'rovingizni tahlil qilaman.</p>'
    + '    <button class="vai-stop" id="vaiStopBtn">To\'xtatish</button>'
    + '  </div>'
    + '</div>';
  document.body.appendChild(root);

  var $ = function (id) { return document.getElementById(id); };
  var elBody = $('vaiBody'), elInput = $('vaiInput'), elSugg = $('vaiSugg'),
      elAnalysis = $('vaiAnalysis'), elListen = $('vaiListen'), elLive = $('vaiLive'),
      elMic = $('vaiMicBtn');

  /* ============================================================
     1) MATN NORMALLASHTIRISH (lotin + kirill)
     ============================================================ */
  var CYR = {
    'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'j','з':'z','и':'i','й':'y',
    'к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f',
    'х':'x','ц':'s','ч':'ch','ш':'sh','щ':'sh','ъ':'','ы':'i','ь':'','э':'e','ю':'yu','я':'ya',
    'ў':'o','қ':'q','ғ':'g','ҳ':'h'
  };
  function norm(s) {
    s = (s || '').toLowerCase();
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      out += (CYR[ch] !== undefined) ? CYR[ch] : ch;
    }
    return out
      .replace(/[ʻʼ‘’'`´]/g, '')  // o' ʻ ʼ ' `
      .replace(/[^a-z0-9\s.,?!$-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function has(t, words) {
    for (var i = 0; i < words.length; i++) { if (t.indexOf(words[i]) > -1) return true; }
    return false;
  }

  /* ============================================================
     2) LUG'AT — kalit so'zlar
     ============================================================ */
  var TAG_WORDS = {
    sport:       ['sport', 'sportiv', 'tez mashina', 'yuguruk', 'shustriy', 'drayv'],
    hypercar:    ['giper', 'hypercar', 'supercar', 'superkar', 'eng tez', 'ferrari darajasi'],
    suv:         ['suv', 'krossover', 'krosover', 'jip', 'jeep', 'yoltanlamas', 'katta mashina', 'balandligi'],
    sedan:       ['sedan', 'biznes klass', 'biznes-klass', 'ofis uchun'],
    electric:    ['elektr', 'elektromobil', 'elektrik', 'tesla', 'zaryad', 'benzinsiz'],
    convertible: ['kabriolet', 'kabrio', 'ochiq tom', 'tomsiz', 'roadster', 'yozgi sayr'],
    coupe:       ['kupe', 'coupe', 'ikki eshik'],
    hybrid:      ['gibrid', 'hybrid']
  };
  var BRAND_ALIAS = {
    'Porsche': ['porsche', 'porshe', 'porshye'],
    'Ferrari': ['ferrari', 'ferari'],
    'Lamborghini': ['lamborghini', 'lambo', 'lamborgini'],
    'McLaren': ['mclaren', 'maklaren'],
    'Rolls-Royce': ['rolls', 'rols', 'royce'],
    'Mercedes-Benz': ['mercedes', 'mersedes', 'benz', 'mers'],
    'BMW': ['bmw', 'bemve', 'bumer'],
    'Tesla': ['tesla'],
    'Audi': ['audi', 'avdi'],
    'Land Rover': ['land rover', 'range rover', 'rendj', 'lendrover'],
    'Bentley': ['bentley', 'bentli'],
    'Aston Martin': ['aston', 'aston martin'],
    'Bugatti': ['bugatti', 'bugati'],
    'Maserati': ['maserati', 'mazerati']
  };

  /* ============================================================
     3) OVOZLI TAHLIL — so'rovdan ma'no birliklarini ajratish
     ============================================================ */
  function parseMoney(t) {
    var re = /(\d+(?:[.,]\d+)?)\s*(mingga|ming|k\b|mln|million|millon)?/g, m, vals = [];
    while ((m = re.exec(t)) !== null) {
      var n = parseFloat(m[1].replace(',', '.'));
      if (!isFinite(n)) continue;
      var mult = m[2] || '';
      if (mult.indexOf('ming') === 0 || mult === 'k') n *= 1000;
      else if (mult.indexOf('ml') === 0) n *= 1000000;
      if (n < 20) continue;                       // "3 kishi", "2024 yil" kabi shovqinlar
      if (n > 1900 && n < 2100 && /yil/.test(t)) continue;
      vals.push(n);
    }
    return vals;
  }

  function analyze(raw) {
    var t = norm(raw);
    var a = { text: raw, norm: t, tags: [], brand: null, brands: [], budget: null, budgetDir: 'max', intent: 'chat', traits: [] };

    /* --- kuzov turi / toifa --- */
    Object.keys(TAG_WORDS).forEach(function (tag) {
      if (has(t, TAG_WORDS[tag]) && a.tags.indexOf(tag) === -1) a.tags.push(tag);
    });
    /* --- hayotiy kontekst --- */
    if (has(t, ['oila', 'bolam', 'bolalar', 'farzand', 'oilaviy', 'kop odam', 'sayohat'])) {
      a.traits.push('family');
      if (!a.tags.length) { a.tags.push('suv'); a.tags.push('sedan'); }
    }
    if (has(t, ['toy uchun', 'toyga', 'toyda', 'toyim', 'kelin', 'nikoh', 'tantana', 'bayram'])) { a.traits.push('event'); if (!a.tags.length) a.tags.push('convertible'); }
    if (has(t, ['arzon', 'tejam', 'ekonom', 'kam pul', 'qimmat emas', 'hamyonbop', 'imkonim kam'])) a.traits.push('cheap');
    if (has(t, ['hashamat', 'lyuks', 'luxury', 'premium', 'dabdaba', 'obro', 'status'])) a.traits.push('luxury');
    if (has(t, ['tez', 'tezkor', 'tezlik', 'kuchli', 'quvvat', 'ot kuchi', 'razgon', 'shiddat'])) a.traits.push('fast');
    if (has(t, ['kunlik', 'har kuni', 'ishga', 'shahar ichida', 'kundalik'])) a.traits.push('daily');

    /* --- brend --- */
    Object.keys(BRAND_ALIAS).forEach(function (b) {
      if (has(t, BRAND_ALIAS[b])) a.brands.push(b);
    });
    a.brand = a.brands[0] || null;

    /* --- byudjet --- */
    var money = parseMoney(t);
    if (money.length) {
      a.budget = Math.max.apply(null, money);
      if (has(t, ['dan yuqori', 'dan ortiq', 'dan kop', 'boshlab', 'dan tepa'])) a.budgetDir = 'min';
      if (money.length > 1) { a.budgetRange = [Math.min.apply(null, money), Math.max.apply(null, money)]; }
      a.perDay = has(t, ['kuniga', 'kunlik', 'bir kun', 'sutka', 'kun uchun']);
    }

    /* --- niyat (intent) --- */
    if (has(t, ['salom', 'assalom', 'hayrli', 'xayrli', 'qalaysiz', 'yaxshimisiz'])) a.intent = 'greet';
    else if (has(t, ['rahmat', 'tashakkur', 'minnatdor'])) a.intent = 'thanks';
    else if (has(t, ['xayr', 'korishguncha', 'salomat bol'])) a.intent = 'bye';
    else if (has(t, ['nima qila olasan', 'yordam ber', 'qanday ishlaysan', 'imkoniyat', 'kim san', 'kimsan'])) a.intent = 'help';
    else if (has(t, ['baholash', 'mashinamni sot', 'sotmoqchiman', 'narxini bil', 'otkazib berish narxi', 'appraisal'])) a.intent = 'sell';
    else if (has(t, ['hujjat', 'guvohnoma', 'prava', 'pasport', 'yosh chegara'])) a.intent = 'docs';
    else if (has(t, ['tolov', 'karta', 'naqd', 'kredit', 'muddatli', 'bolib tolash', 'rassrochka'])) a.intent = 'payment';
    else if (has(t, ['yetkaz', 'dostavka', 'olib kel', 'manzil', 'qayerdasiz', 'ofis', 'ish vaqti', 'telefon', 'aloqa'])) a.intent = 'contact';
    else if (has(t, ['saqlangan', 'sevimli', 'yoqtirgan', 'favorit', 'wishlist'])) a.intent = 'saved';
    else if (has(t, ['solishtir', 'taqqosla', 'farqi', 'qaysi biri yaxshi', 'qaysinisi yaxshi'])) a.intent = 'compare';
    else if (has(t, ['brend', 'ishlab chiqaruvchi', 'kompaniya', 'markalar'])) a.intent = 'brands';
    else if (has(t, ['maqola', 'jurnal', 'blog', 'yangilik', 'oqish'])) a.intent = 'journal';
    else if (has(t, ['ijara', 'ijaraga', 'band qil', 'buyurtma', 'rent', 'arenda'])) a.intent = 'rent';
    else if (has(t, ['sotib ol', 'sotib olmoqchi', 'xarid', 'sotuvda', 'sotib olsam'])) a.intent = 'buy';
    else if (has(t, ['narx', 'qancha', 'qanchaga', 'qiymati', 'price'])) a.intent = 'price';
    else if (a.tags.length || a.brand || a.budget || a.traits.length ||
             has(t, ['tavsiya', 'maslahat', 'taklif', 'tanla', 'qidir', 'izla', 'kerak', 'qaysi mashina', 'nima olsam'])) a.intent = 'recommend';

    return a;
  }

  /* ---- global bog'lanish: sahifadagi const/let e'lonlari window'da bo'lmaydi ---- */
  function gvar(name) {
    try {
      return (new Function('try{return typeof ' + name + ' !== "undefined" ? ' + name + ' : undefined}catch(e){return undefined}'))();
    } catch (e) {
      return window[name];
    }
  }
  function gfn(name) {
    var f = gvar(name);
    return (typeof f === 'function') ? f : null;
  }

  /* ============================================================
     4) KATALOG — sahifadagi real ma'lumotdan foydalanamiz
     ============================================================ */
  var FALLBACK = [
    { title: 'Porsche 911 Turbo S', brand: 'Porsche', price: 950, tags: ['hypercar', 'sport', 'coupe'], hp: 650, speed: 330, img: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=600&q=80' },
    { title: 'Mercedes-Benz S-Class', brand: 'Mercedes-Benz', price: 420, tags: ['daily', 'sedan'], hp: 429, speed: 250, img: 'https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=600&q=80' },
    { title: 'Tesla Model S Plaid', brand: 'Tesla', price: 380, tags: ['daily', 'electric', 'sedan'], hp: 1020, speed: 322, img: 'https://images.unsplash.com/photo-1560958089-b8a1929cea89?auto=format&fit=crop&w=600&q=80' },
    { title: 'Range Rover Autobiography', brand: 'Land Rover', price: 480, tags: ['daily', 'suv'], hp: 523, speed: 225, img: 'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=600&q=80' },
    { title: 'Rolls-Royce Dawn', brand: 'Rolls-Royce', price: 1100, tags: ['convertible', 'daily'], hp: 563, speed: 250, img: 'https://images.unsplash.com/photo-1631295868223-63265b40d9e4?auto=format&fit=crop&w=600&q=80' }
  ];

  function catalog() {
    var src = gvar('CARS');
    if (!Array.isArray(src)) src = null;
    if (!src || !src.length) return FALLBACK.slice();
    return src.map(function (c) {
      var own = Array.isArray(c.tags) && c.tags.length;
      var tags = own ? c.tags.slice() : [];
      if (c.bodyType && tags.indexOf(c.bodyType) === -1) tags.push(c.bodyType);
      if (c.typeTag) {
        var tt = String(c.typeTag).toLowerCase();
        if (tt.indexOf('electric') > -1) tags.push('electric');
        if (tt.indexOf('hybrid') > -1) tags.push('hybrid');
      }
      /* sahifada tayyor teg bo'lmasa (sotuv katalogi), texnik ko'rsatkichdan chiqaramiz */
      if (!own) {
        if (tags.indexOf('coupe') > -1 || (c.hp || 0) >= 600) tags.push('sport');
        if ((c.hp || 0) >= 800) tags.push('hypercar');
        if (tags.indexOf('suv') > -1 || tags.indexOf('sedan') > -1) tags.push('daily');
      }
      return {
        id: c.id,
        title: c.name || ((c.brand || '') + ' ' + (c.model || '')).trim(),
        brand: c.brand,
        price: c.price,
        tags: tags,
        hp: c.hp || 0,
        speed: c.speed || (c.topSpeed ? Math.round(c.topSpeed * 1.609) : 0),
        year: c.year, mileage: c.mileage, accel: c.accel,
        img: c.img
      };
    });
  }

  function money(n) {
    if (n == null) return '';
    return '$' + Number(n).toLocaleString('en-US');
  }
  function priceLabel(c) {
    return MODE === 'sale' ? money(c.price) : money(c.price) + ' <small>/kun</small>';
  }

  /* ============================================================
     5) TAVSIYA DVIGATELI — ballash
     ============================================================ */
  function budgetFor(a) {
    var b = a.budget;
    if (!b) return null;
    if (MODE === 'sale' && b < 20000) b = b * 1000;    // "300 ming" ham, "300" ham => $300k
    if (MODE === 'rent' && b > 20000) return null;     // sotuv narxi kunlik ijaraga mos emas
    return b;
  }

  function recommend(a, limit) {
    var list = catalog();
    var meta = { tagFiltered: false, overBudget: false, cheapest: null, brandMissing: false };
    var budget = budgetFor(a);

    /* --- qattiq filtr: toifa --- */
    if (a.tags.length) {
      var m = list.filter(function (c) {
        return a.tags.some(function (t) { return c.tags.indexOf(t) > -1; });
      });
      if (m.length) { list = m; meta.tagFiltered = true; }
    }
    /* --- qattiq filtr: brend --- */
    var wanted = (a.brands && a.brands.length) ? a.brands : (a.brand ? [a.brand] : []);
    if (wanted.length) {
      var bm = list.filter(function (c) { return wanted.indexOf(c.brand) > -1; });
      if (bm.length) list = bm; else meta.brandMissing = true;
    }
    /* --- byudjet: mos bo'lmasa, eng hamyonboplarini taklif qilamiz --- */
    if (budget && a.budgetDir === 'max') {
      var within = list.filter(function (c) { return c.price <= budget * 1.02; });
      if (within.length) { list = within; }
      else {
        meta.overBudget = true;
        list = list.slice().sort(function (x, y) { return x.price - y.price; });
        meta.cheapest = list[0] ? list[0].price : null;
        list = list.slice(0, 3);
      }
    }
    if (budget && a.budgetDir === 'min') {
      var above = list.filter(function (c) { return c.price >= budget; });
      if (above.length) list = above;
    }

    /* --- ballash --- */
    var scored = list.map(function (c) {
      var s = 0, why = [];
      a.tags.forEach(function (tg) {
        if (c.tags.indexOf(tg) > -1 && why.length < 2) why.push(uzTag(tg));
      });
      if (wanted.indexOf(c.brand) > -1) { s += 4; why.unshift(c.brand); }
      if (budget && a.budgetDir === 'max' && !meta.overBudget) {
        s += 2 + (1 - c.price / budget) * 1.6;
        why.push('byudjetga mos');
      }
      if (a.traits.indexOf('fast') > -1) s += (c.speed / 340) * 2.4 + (c.hp / 1000) * 2;
      if (a.traits.indexOf('luxury') > -1) s += Math.min(c.price / (MODE === 'sale' ? 800000 : 1600), 1) * 2.6;
      if (a.traits.indexOf('cheap') > -1) s += (1 - Math.min(c.price / (MODE === 'sale' ? 800000 : 1600), 1)) * 3;
      if (a.traits.indexOf('family') > -1 && (c.tags.indexOf('suv') > -1 || c.tags.indexOf('sedan') > -1)) { s += 2.6; why.push('oila uchun qulay'); }
      if (a.traits.indexOf('daily') > -1 && (c.tags.indexOf('daily') > -1 || c.tags.indexOf('sedan') > -1 || c.tags.indexOf('suv') > -1)) s += 1.8;
      if (a.traits.indexOf('event') > -1 && (c.tags.indexOf('convertible') > -1 || c.price > (MODE === 'sale' ? 400000 : 900))) s += 2;
      if (c.mileage != null) s += Math.max(0, 1 - c.mileage / 40000);
      s += (c.hp || 0) / 4000;
      return { car: c, score: s, why: why.slice(0, 3) };
    });

    scored.sort(function (x, y) { return y.score - x.score; });
    var top = scored.slice(0, limit || 3);
    if (meta.overBudget) top.sort(function (x, y) { return x.car.price - y.car.price; });
    top.meta = meta;
    return top;
  }

  function uzTag(t) {
    return ({
      sport: 'sport', hypercar: 'gipermobil', suv: 'krossover', sedan: 'sedan',
      electric: 'elektromobil', convertible: 'kabriolet', coupe: 'kupe',
      hybrid: 'gibrid', daily: 'kundalik'
    })[t] || t;
  }

  /* ============================================================
     6) JAVOB GENERATORI (o'zbekcha)
     ============================================================ */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  var FAQ = {
    docs: 'Ijaraga olish uchun: pasport yoki ID-karta, haydovchilik guvohnomasi (kamida 2 yil tajriba) va 21 yoshdan katta bo\'lish talab etiladi. Depozit mashina sinfiga qarab $500 dan boshlanadi.',
    payment: 'To\'lovni Visa/Mastercard, UzCard/Humo, bank o\'tkazmasi yoki naqd pulda amalga oshirishingiz mumkin. Sotib olishda 12 oygacha muddatli to\'lov imkoniyati ham bor.',
    contact: 'Biz har kuni 09:00–21:00 da ishlaymiz. Toshkent bo\'ylab mashinani 90 daqiqada bepul yetkazib beramiz. Aloqa: +998 71 200 00 00.'
  };

  function respond(a) {
    var out = { text: '', cars: [], actions: [] };

    switch (a.intent) {
      case 'greet':
        out.text = pick([
          'Assalomu alaykum! Men Veloce AI maslahatchisiman. Qanday mashina qidiryapsiz?',
          'Salom! Men sizga mos avtomobilni tanlashda yordam beraman. Byudjetingiz va maqsadingizni ayting.'
        ]);
        return out;

      case 'thanks':
        out.text = pick(['Arzimaydi! Yana savol bo\'lsa, bemalol so\'rang.', 'Doim xizmatdamiz. Yaxshi yo\'l tilayman!']);
        return out;

      case 'bye':
        out.text = 'Xayr! Veloce\'ni tanlaganingiz uchun rahmat.';
        return out;

      case 'help':
        out.text = 'Men quyidagilarni qila olaman:\n• Byudjet va ehtiyojingizga qarab mashina tavsiya qilaman\n• Ovozli so\'rovingizni tahlil qilaman (mikrofon tugmasi)\n• Saytdagi filtrlarni o\'zim sozlab beraman\n• Ijara shartlari, hujjatlar va to\'lov haqida ma\'lumot beraman\n\nMasalan: "Kuniga 500 dollargacha sport mashina kerak".';
        return out;

      case 'docs':    out.text = FAQ.docs; return out;
      case 'payment': out.text = FAQ.payment; return out;
      case 'contact': out.text = FAQ.contact; return out;

      case 'sell':
        out.text = 'Mashinangizni sotmoqchimisiz? Bir necha soniyada dastlabki narx taklifini bera olaman — brend, model, yil va yurgan masofasini kiritish kifoya.';
        out.actions.push({ label: 'Baholashni boshlash', run: actionAppraisal });
        return out;

      case 'saved':
        out.text = 'Saqlangan avtomobillaringizni ochib beraman.';
        out.actions.push({ label: 'Saqlanganlarni ko\'rish', run: actionSaved });
        return out;

      case 'brands':
        out.text = 'Bizda 40+ premium brend bor — Porsche, Ferrari, Lamborghini, Rolls-Royce va boshqalar. Brendlar sahifasida har birining tarixi va modellari bilan tanishishingiz mumkin.';
        out.actions.push({ label: 'Brendlar sahifasi', run: function () { location.href = BASE + 'pages/brands.html'; } });
        return out;

      case 'journal':
        out.text = 'Jurnalimizda haydash marshrutlari, texnika yangiliklari va bozor tahlillari chiqadi.';
        out.actions.push({ label: 'Jurnalni ochish', run: function () { location.href = BASE + 'pages/journal.html'; } });
        return out;

      case 'buy':
        out.text = 'Sotuvdagi avtomobillar bo\'limida 100+ tekshirilgan mashina bor. Byudjetingizni ayting — mos variantlarni filtrlab beraman.';
        if (PAGE !== 'buy') out.actions.push({ label: 'Sotuvdagi mashinalar', run: function () { location.href = BASE + 'pages/buy.html'; } });
        break;

      case 'price':
        if (!a.tags.length && !a.brand && !a.budget) {
          out.text = MODE === 'sale'
            ? 'Sotuvdagi narxlar $120,000 dan $950,000 gacha. Qaysi sinf qiziqtiradi — sport, krossover yoki elektromobil?'
            : 'Ijara narxlari kuniga $360 dan $1,600 gacha. Byudjetingizni aytsangiz, aniq variantlarni ko\'rsataman.';
          return out;
        }
        break;

      case 'compare':
        var two;
        if (a.brands && a.brands.length > 1) {
          two = a.brands.slice(0, 2).map(function (b) {
            return recommend({ tags: a.tags, brands: [b], brand: b, traits: a.traits, budget: a.budget, budgetDir: a.budgetDir }, 1)[0];
          }).filter(Boolean);
        } else {
          two = recommend(a, 2);
        }
        if (two.length === 2) {
          var c1 = two[0].car, c2 = two[1].car;
          out.text = c1.title + ' va ' + c2.title + ' ni solishtiraman:\n'
            + '• ' + c1.title + ' — ' + c1.hp + ' o.k., ' + (c1.speed || '—') + ' km/soat, ' + money(c1.price) + (MODE === 'rent' ? '/kun' : '') + '\n'
            + '• ' + c2.title + ' — ' + c2.hp + ' o.k., ' + (c2.speed || '—') + ' km/soat, ' + money(c2.price) + (MODE === 'rent' ? '/kun' : '') + '\n'
            + (c1.price <= c2.price ? c1.title + ' hamyonboproq' : c2.title + ' hamyonboproq')
            + ', ' + (c1.hp >= c2.hp ? c1.title : c2.title) + ' esa quvvatliroq.';
          out.cars = two;
          return out;
        }
        break;
    }

    /* --- asosiy stsenariy: tavsiya --- */
    var top = recommend(a, 3);
    var intro = [];
    var bShown = budgetFor(a);
    if (bShown) intro.push(money(bShown) + (MODE === 'rent' ? ' kunlik' : '') + ' byudjet');
    if (MODE === 'rent' && a.budget && a.budget > 20000 && !a.perDay) {
      out.actions.push({
        label: 'Sotuvdagi mashinalar',
        run: function () { location.href = BASE + 'pages/buy.html'; }
      });
    }
    if (a.tags.length) intro.push(a.tags.map(uzTag).join(' / '));
    if (a.brand) intro.push(a.brand);

    if (!top.length) {
      out.text = 'Afsuski bu shartlarga mos variant topilmadi. Byudjetni biroz oshirish yoki boshqa sinfni ko\'rib chiqishni taklif qilaman.';
      return out;
    }

    if (top.meta && top.meta.overBudget) {
      var need = top.meta.cheapest;
      out.text = 'Bu byudjetda ' + (a.tags.length ? a.tags.map(uzTag).join(' / ') + ' ' : '') + 'variant topilmadi — '
        + 'bu toifa ' + money(need) + (MODE === 'rent' ? ' /kun' : '') + ' dan boshlanadi. '
        + 'Eng hamyonbop takliflar:';
      out.cars = top;
      out.actions.push({ label: 'Barcha variantlarni ko\'rish', run: function () { applySiteFilter(a); } });
      return out;
    }
    if (top.meta && top.meta.brandMissing && a.brand) {
      out.text = a.brand + ' hozircha katalogda yo\'q, lekin shunga yaqin variantlarni tavsiya qilaman:';
      out.cars = top;
      return out;
    }
    if (intro.length) {
      out.text = 'So\'rovingizni tahlil qildim — ' + intro.join(', ') + '. Mana eng mos ' + top.length + ' ta variant:';
    } else {
      out.text = pick([
        'Mana sizga tavsiya qilaman:',
        'Eng ko\'p tanlanadigan variantlar:'
      ]);
    }
    out.cars = top;

    /* saytdagi filtrni ham sozlaymiz */
    if (a.tags.length || a.brand) {
      out.actions.push({
        label: 'Saytda filtrlab ko\'rsatish',
        run: function () { applySiteFilter(a); }
      });
    }
    return out;
  }

  /* ============================================================
     7) AGENT HARAKATLARI — sayt bilan ishlash
     ============================================================ */
  function toastSafe(msg) { var f = gfn('toast'); if (f) f(msg); }

  function applySiteFilter(a) {
    if (PAGE === 'buy') {
      var s = gvar('state');
      if (!s || !s.brands || !s.bodyTypes) return;
      var bodyMap = { suv: 'suv', sedan: 'sedan', coupe: 'coupe', convertible: 'convertible', sport: 'coupe', hypercar: 'coupe' };
      s.brands.clear(); s.bodyTypes.clear();
      if (a.brand) s.brands.add(a.brand);
      a.tags.forEach(function (t) { if (bodyMap[t]) s.bodyTypes.add(bodyMap[t]); });
      if (a.budget) {
        var b = a.budget < 20000 ? a.budget * 1000 : a.budget;
        s.priceMax = Math.min(950000, Math.max(120000, b));
        s.priceMin = 120000;
        var ur = gfn('updateRangeUI'); if (ur) ur();
      }
      s.page = 1;
      var ra = gfn('renderAll'); if (ra) ra();
      var grid = document.getElementById('carGrid');
      if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toastSafe('AI filtrlarni sozladi');
      closePanel();
      return;
    }
    if (PAGE === 'home') {
      var tag = a.tags[0];
      var acf = gfn('applyCategoryFilter');
      if (tag && acf) {
        var homeMap = { sport: 'sport', hypercar: 'hypercar', suv: 'suv', sedan: 'sedan', electric: 'electric', convertible: 'convertible', coupe: 'sport' };
        acf(homeMap[tag] || 'sport');
        toastSafe('AI kategoriya bo\'yicha filtrladi');
        closePanel();
        return;
      }
      if (a.brand) {
        var sel = document.getElementById('brandSelect');
        if (sel) {
          for (var i = 0; i < sel.options.length; i++) {
            if (sel.options[i].value === a.brand) {
              sel.value = a.brand;
              sel.dispatchEvent(new Event('change'));
              closePanel();
              return;
            }
          }
        }
      }
    }
    /* boshqa sahifalar — sotuvga o'tkazamiz */
    location.href = BASE + 'pages/buy.html' + (a.brand ? '?brand=' + encodeURIComponent(a.brand) : '');
  }

  function actionAppraisal() {
    var f = gfn('openAppraisalModal');
    if (PAGE === 'home' && f) { f(); closePanel(); }
    else location.href = BASE + 'index.html#sell';
  }
  function actionSaved() {
    var openM = gfn('openModal'),
        saved = gfn('renderSavedModal'),
        wish = gfn('renderWishlistModal');
    if (saved && openM) { saved(); openM('savedModal'); closePanel(); }
    else if (wish && openM) { wish(); openM('wishlistModal'); closePanel(); }
    else location.href = BASE + 'index.html';
  }
  function openCar(car) {
    var rentM = gfn('openRentModal'), inq = gfn('openInquiry');
    if (PAGE === 'home' && rentM && car.id) { rentM(car.id); closePanel(); }
    else if (PAGE === 'buy' && inq && car.id) { inq(car.id); closePanel(); }
    else location.href = BASE + 'pages/buy.html?brand=' + encodeURIComponent(car.brand || '');
  }

  /* ============================================================
     8) UI — xabarlar, kartochkalar, tahlil chiplari
     ============================================================ */
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function scrollDown() { elBody.scrollTop = elBody.scrollHeight; }

  function addMsg(text, who) {
    var d = document.createElement('div');
    d.className = 'vai-msg ' + (who === 'me' ? 'me' : 'bot');
    d.innerHTML = esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    elBody.appendChild(d);
    scrollDown();
    return d;
  }

  function addCars(items) {
    var wrap = document.createElement('div');
    wrap.className = 'vai-cars';
    items.forEach(function (it) {
      var c = it.car, box = document.createElement('div');
      box.className = 'vai-car';
      box.innerHTML = ''
        + '<img src="' + esc(c.img || '') + '" alt="' + esc(c.title) + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">'
        + '<div class="vai-car-info">'
        + '  <h5>' + esc(c.title) + '</h5>'
        + '  <p>' + (c.hp ? c.hp + ' o.k.' : '') + (c.speed ? ' • ' + c.speed + ' km/soat' : '') + (c.year ? ' • ' + c.year : '') + '</p>'
        + '  <div class="vai-car-row"><span class="vai-price">' + priceLabel(c) + '</span>'
        + '  <button class="vai-go">' + (MODE === 'sale' ? 'Batafsil' : 'Ijaraga olish') + '</button></div>'
        + '</div>';
      box.querySelector('.vai-go').addEventListener('click', function () { openCar(c); });
      wrap.appendChild(box);
      if (it.why && it.why.length) {
        var w = document.createElement('div');
        w.className = 'vai-why';
        w.textContent = '↳ ' + it.why.join(' • ');
        wrap.appendChild(w);
      }
    });
    elBody.appendChild(wrap);
    scrollDown();
  }

  function addActions(actions) {
    if (!actions || !actions.length) return;
    var wrap = document.createElement('div');
    wrap.className = 'vai-cars';
    actions.forEach(function (ac) {
      var b = document.createElement('button');
      b.className = 'vai-go';
      b.style.alignSelf = 'flex-start';
      b.style.padding = '8px 14px';
      b.style.fontSize = '12px';
      b.textContent = ac.label;
      b.addEventListener('click', ac.run);
      wrap.appendChild(b);
    });
    elBody.appendChild(wrap);
    scrollDown();
  }

  function showAnalysis(a) {
    var chips = [];
    var intentUz = {
      recommend: 'Tavsiya so\'rovi', greet: 'Salomlashish', help: 'Yordam', price: 'Narx savoli',
      rent: 'Ijara', buy: 'Sotib olish', sell: 'Baholash', docs: 'Hujjatlar', payment: 'To\'lov',
      contact: 'Aloqa', saved: 'Saqlanganlar', compare: 'Taqqoslash', brands: 'Brendlar',
      journal: 'Jurnal', thanks: 'Minnatdorchilik', bye: 'Xayrlashuv', chat: 'Umumiy savol'
    };
    chips.push({ t: intentUz[a.intent] || a.intent, grey: true });
    var bChip = budgetFor(a);
    if (bChip) chips.push({ t: money(bChip) + (a.budgetDir === 'min' ? ' dan' : ' gacha') + (MODE === 'rent' ? ' /kun' : '') });
    a.tags.forEach(function (t) { chips.push({ t: uzTag(t) }); });
    if (a.brand) chips.push({ t: a.brand });
    var traitUz = { family: 'oilaviy', cheap: 'tejamkor', luxury: 'hashamatli', fast: 'tezkor', daily: 'kundalik', event: 'tantana' };
    a.traits.forEach(function (t) { if (traitUz[t]) chips.push({ t: traitUz[t] }); });

    elAnalysis.innerHTML = '<div class="vai-alabel">So\'rov tahlili</div>' + chips.map(function (c) {
      return '<span class="vai-chip' + (c.grey ? ' grey' : '') + '">' + esc(c.t) + '</span>';
    }).join('');
    elAnalysis.classList.add('show');
  }

  /* ============================================================
     9) OVOZLI JAVOB (Text-to-Speech)
     ------------------------------------------------------------
     Brauzerning o'z sintezatorida o'zbek ovozi YO'Q. Shuning uchun
     haqiqiy o'zbekcha ovoz uchun tashqi TTS provayderi ulanadi:

       aisha  — back.aisha.group (o'zbek tili uchun maxsus model)
       azure  — uz-UZ-MadinaNeural / uz-UZ-SardorNeural
       proxy  — o'z backendingiz (kalit serverda qoladi — tavsiya etiladi)
       browser— zaxira: brauzer sintezatori (o'zbekcha emas)

     Sozlash (skript ulanishidan OLDIN):
       <script>window.VELOCE_TTS = { provider:'proxy', url:'/api/tts' };</script>
     yoki ish vaqtida:
       VeloceAI.voice.use('aisha', { apiKey:'...', remember:true });
     ============================================================ */
  var voices = [];
  function loadVoices() { try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { voices = []; } }
  if ('speechSynthesis' in window) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
  function bestVoice() {
    if (!voices.length) loadVoices();
    var order = ['uz', 'tr', 'az', 'ru', 'kk'];   // o'zbek yo'q bo'lsa — talaffuzi yaqin tillar
    for (var i = 0; i < order.length; i++) {
      for (var j = 0; j < voices.length; j++) {
        if ((voices[j].lang || '').toLowerCase().indexOf(order[i]) === 0) return voices[j];
      }
    }
    return null;
  }

  /* ---------- provayderlar: matn -> audio URL ---------- */
  function escXml(t) {
    return String(t).replace(/[<>&'"]/g, function (c) {
      return ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c];
    });
  }

  var PROVIDERS = {
    /* Aisha — o'zbek tiliga moslangan TTS (aisha.group) */
    aisha: function (text, cfg) {
      var host = cfg.host || 'https://back.aisha.group';
      var fd = new FormData();
      fd.append('transcript', text);
      fd.append('language', cfg.language || 'uz');
      fd.append('model', cfg.model || 'Gulnoza');
      fd.append('mood', cfg.mood || 'Neutral');
      fd.append('speed', String(cfg.speed || 1.0));
      return fetch(cfg.endpoint || (host + '/api/v1/tts/post/'), {
        method: 'POST',
        headers: { 'X-Api-Key': cfg.apiKey || '', 'Accept-Language': 'uz' },
        body: fd
      }).then(function (r) {
        if (!r.ok) throw new Error('Aisha TTS: HTTP ' + r.status);
        return r.json();
      }).then(function (d) {
        var pth = d.audio_path || d.audio || d.url;
        if (!pth) throw new Error('Aisha TTS: audio qaytmadi');
        return /^https?:/.test(pth) ? pth : (host + pth);
      });
    },

    /* Azure Speech — uz-UZ-MadinaNeural (ayol) / uz-UZ-SardorNeural (erkak) */
    azure: function (text, cfg) {
      if (!cfg.region) throw new Error('Azure TTS: region ko\'rsatilmagan');
      var voice = cfg.voice || 'uz-UZ-MadinaNeural';
      var ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="uz-UZ">'
               + '<voice name="' + voice + '">' + escXml(text) + '</voice></speak>';
      return fetch('https://' + cfg.region + '.tts.speech.microsoft.com/cognitiveservices/v1', {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': cfg.key || '',
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': cfg.format || 'audio-24khz-48kbitrate-mono-mp3'
        },
        body: ssml
      }).then(function (r) {
        if (!r.ok) throw new Error('Azure TTS: HTTP ' + r.status);
        return r.blob();
      }).then(function (b) { return URL.createObjectURL(b); });
    },

    /* O'z backendingiz — API kalit brauzerga chiqmaydi (production yo'li) */
    proxy: function (text, cfg) {
      return fetch(cfg.url, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, cfg.headers || {}),
        body: JSON.stringify({ text: text, lang: cfg.language || 'uz', voice: cfg.voice })
      }).then(function (r) {
        if (!r.ok) throw new Error('TTS proxy: HTTP ' + r.status);
        var ct = (r.headers.get('content-type') || '').toLowerCase();
        /* ba'zi xizmatlar audio'ni octet-stream deb qaytaradi */
        if (ct.indexOf('audio') > -1 || ct.indexOf('octet-stream') > -1 || ct.indexOf('binary') > -1) {
          return r.blob().then(function (b) {
            var typed = b.type && b.type.indexOf('audio') > -1 ? b : new Blob([b], { type: 'audio/wav' });
            return URL.createObjectURL(typed);
          });
        }
        return r.json().then(function (d) {
          if (d.url) return d.url;
          if (d.audio_base64) return 'data:audio/mpeg;base64,' + d.audio_base64;
          throw new Error('TTS proxy: audio qaytmadi');
        });
      });
    }
  };

  /* ---------- holat ---------- */
  var ttsCfg = window.VELOCE_TTS || prefs.tts || { provider: 'browser' };
  var ttsCache = {};          // matn -> audio URL (takroriy so'zlar qayta so'ralmaydi)
  var audioEl = null;
  var remoteSpeaking = false;
  var warned = false;
  var ttsFails = 0;

  function getAudio() {
    if (!audioEl) { audioEl = new Audio(); audioEl.preload = 'auto'; }
    return audioEl;
  }
  function cancelSpeech() {
    remoteSpeaking = false;
    try {
      if (audioEl) { audioEl.onplaying = audioEl.onended = audioEl.onerror = null; audioEl.pause(); }
    } catch (e) {}
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
  }
  function speaking() {
    if (remoteSpeaking) return true;
    try { return !!(window.speechSynthesis.speaking || window.speechSynthesis.pending); }
    catch (e) { return false; }
  }

  function playUrl(url, opts) {
    return new Promise(function (resolve, reject) {
      var a = getAudio();
      a.onplaying = function () { remoteSpeaking = true; if (opts.onstart) opts.onstart(); };
      a.onended = function () { remoteSpeaking = false; if (opts.onend) opts.onend(); resolve(); };
      a.onerror = function () { remoteSpeaking = false; reject(new Error('Audio ijro etilmadi')); };
      a.src = url;
      var pr = a.play();
      if (pr && pr.catch) pr.catch(reject);
    });
  }

  function speakRemote(text, opts) {
    var fn = PROVIDERS[ttsCfg.provider];
    if (!fn) return Promise.reject(new Error('Noma\'lum TTS provayderi'));
    if (ttsCache[text]) return playUrl(ttsCache[text], opts);
    return Promise.resolve()
      .then(function () { return fn(text, ttsCfg); })
      .then(function (url) { ttsFails = 0; ttsCache[text] = url; return playUrl(url, opts); });
  }

  function speakBrowser(text, opts) {
    if (!('speechSynthesis' in window)) return null;
    try {
      var u = new SpeechSynthesisUtterance(text);
      var v = bestVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'uz-UZ'; }
      u.rate = 0.98; u.pitch = 1;
      u.onstart = function () { if (opts.onstart) opts.onstart(); };
      u.onend = function () { if (opts.onend) opts.onend(); };
      u.onerror = function (e) { if (opts.onerror) opts.onerror(e); };
      window.speechSynthesis.speak(u);
      return u;
    } catch (e) { return null; }
  }

  function isRemoteTts() { return !!(ttsCfg.provider && ttsCfg.provider !== 'browser'); }

  /* opts: { onstart, onend, onerror, onblocked }
     onblocked — brauzer autoplay siyosati ovozni to'xtatgani aniq bo'lganda
     chaqiriladi (taxmin qilinmaydi, haqiqiy signal bo'yicha). */
  function speak(text, opts) {
    opts = opts || {};
    if (!prefs.voice || !text) return null;
    cancelSpeech();
    var clean = String(text).replace(/[•↳*]/g, ' ').replace(/\s+/g, ' ').trim();
    if (clean.length > 420) clean = clean.slice(0, 420);

    var started = false;
    var inner = {
      onstart: function () { started = true; if (opts.onstart) opts.onstart(); },
      onend: opts.onend,
      onerror: opts.onerror
    };

    /* brauzer sintezatorida "boshlandimi" degan aniq signal yo'q —
       qisqa kutib, holatini tekshiramiz */
    function browserPath() {
      speakBrowser(clean, inner);
      setTimeout(function () {
        if (!started && !speaking() && opts.onblocked) opts.onblocked();
      }, 1100);
    }

    if (isRemoteTts()) {
      speakRemote(clean, inner).catch(function (err) {
        if (err && err.name === 'NotAllowedError') {
          if (opts.onblocked) opts.onblocked();
          return;
        }
        if (!warned) {
          warned = true;
          console.warn('[Veloce AI] TTS provayderi ishlamadi, brauzer ovoziga qaytildi:', err && err.message);
        }
        /* provayder ketma-ket 2 marta ishlamasa — shu sessiyada uni bezovta qilmaymiz */
        if (++ttsFails >= 2) ttsCfg = { provider: 'browser' };
        browserPath();
      });
      return null;
    }
    browserPath();
    return null;
  }

  /* ============================================================
     10) OVOZNI TANISH (Speech-to-Text)
     ============================================================ */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, listening = false, langIdx = 0;
  var LANGS = ['uz-UZ', 'tr-TR', 'ru-RU'];   // brauzer uz-UZ ni qo'llamasa — navbatdagisi

  function setListening(on) {
    listening = on;
    elListen.classList.toggle('show', on);
    elMic.classList.toggle('rec', on);
    if (on) elLive.textContent = 'Gapiring — so\'rovingizni tahlil qilaman.';
    elLive.classList.remove('live');
  }

  function startListening() {
    if (!SR) {
      addMsg('Brauzeringiz ovozli kiritishni qo\'llab-quvvatlamaydi. Chrome yoki Edge\'da urinib ko\'ring — yoki savolingizni yozib yuboring.', 'bot');
      return;
    }
    if (listening) { stopListening(); return; }
    cancelSpeech();

    rec = new SR();
    rec.lang = LANGS[langIdx];
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 3;

    var finalText = '';
    rec.onstart = function () { setListening(true); };
    rec.onresult = function (ev) {
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      elLive.textContent = (finalText + ' ' + interim).trim() || 'Tinglayapman...';
      elLive.classList.add('live');
    };
    rec.onerror = function (ev) {
      setListening(false);
      if (ev.error === 'language-not-supported' && langIdx < LANGS.length - 1) {
        langIdx++;
        startListening();
        return;
      }
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        addMsg('Mikrofonga ruxsat berilmadi. Brauzer manzil qatoridagi qulf belgisidan mikrofonni yoqing.', 'bot');
      } else if (ev.error === 'no-speech') {
        addMsg('Ovoz eshitilmadi. Mikrofon tugmasini bosib qaytadan urinib ko\'ring.', 'bot');
      }
    };
    rec.onend = function () {
      setListening(false);
      var t = finalText.trim();
      if (t) send(t, true);
    };
    try { rec.start(); } catch (e) { setListening(false); }
  }
  function stopListening() {
    if (rec) { try { rec.stop(); } catch (e) {} }
    setListening(false);
  }

  /* ============================================================
     11) XABAR YUBORISH OQIMI
     ============================================================ */
  var history = [];
  var busy = false;

  function typingOn() {
    var d = document.createElement('div');
    d.className = 'vai-typing';
    d.innerHTML = '<i></i><i></i><i></i>';
    elBody.appendChild(d);
    scrollDown();
    return d;
  }

  function send(text, fromVoice) {
    text = (text || '').trim();
    if (!text || busy) return;
    busy = true;
    elInput.value = '';
    addMsg(text, 'me');
    history.push({ role: 'user', text: text });

    var a = analyze(text);
    showAnalysis(a);

    var typing = typingOn();
    var delay = fromVoice ? 380 : 520;

    resolveAnswer(text, a).then(function (res) {
      setTimeout(function () {
        typing.remove();
        addMsg(res.text, 'bot');
        if (res.cars && res.cars.length) addCars(res.cars);
        if (res.actions && res.actions.length) addActions(res.actions);
        history.push({ role: 'assistant', text: res.text });
        renderSuggestions(a);
        speak(res.text);
        busy = false;
      }, delay);
    });
  }

  /* --- javob manbasi: haqiqiy LLM (agar ulangan bo'lsa) yoki lokal dvigatel --- */
  function resolveAnswer(text, a) {
    var remote = api._remote;
    if (!remote) return Promise.resolve(respond(a));
    var ctx = {
      page: PAGE, mode: MODE,
      analysis: { intent: a.intent, tags: a.tags, brand: a.brand, budget: a.budget, traits: a.traits },
      catalog: catalog().slice(0, 40),
      history: history.slice(-8)
    };
    return Promise.resolve()
      .then(function () { return remote(text, ctx); })
      .then(function (reply) {
        if (!reply) throw new Error('empty');
        if (typeof reply === 'string') return { text: reply, cars: [], actions: [] };
        return { text: reply.text || '', cars: reply.cars || [], actions: reply.actions || [] };
      })
      .catch(function () { return respond(a); });   // xatolikda lokal dvigatel ishlaydi
  }

  /* ============================================================
     12) TAKLIF TUGMALARI
     ============================================================ */
  var SUGG_START = PAGE === 'buy'
    ? ['$300 minggacha sport mashina', 'Oila uchun krossover', 'Elektromobillar bormi?', 'To\'lov shartlari']
    : ['Kuniga $500 gacha mashina', 'To\'y uchun kabriolet', 'Eng tez mashina qaysi?', 'Ijara uchun qanday hujjat kerak?'];

  var SUGG_NEXT = {
    recommend: ['Arzonroq variant bormi?', 'Bulardan qaysi biri tezroq?', 'Ijara shartlari qanday?'],
    price:     ['Byudjetimga mos variantlar', 'Chegirmalar bormi?', 'To\'lov shartlari'],
    rent:      ['Qanday hujjat kerak?', 'Yetkazib berasizmi?', 'Depozit qancha?'],
    buy:       ['Muddatli to\'lov bormi?', 'Kafolat qancha?', 'Tekshirilgan mashinalar'],
    _default:  ['Menga mashina tavsiya qiling', 'Qanday hujjat kerak?', 'Aloqa ma\'lumotlari']
  };

  function renderSuggestions(a) {
    var list = (a && SUGG_NEXT[a.intent]) || SUGG_NEXT._default;
    elSugg.innerHTML = list.map(function (s) {
      return '<button type="button">' + esc(s) + '</button>';
    }).join('');
    Array.prototype.forEach.call(elSugg.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () { send(b.textContent); });
    });
  }

  /* ============================================================
     13) ULASH VA OCHISH/YOPISH
     ============================================================ */
  var greeted = false;
  function openPanel() {
    if (typeof hideIntro === 'function') hideIntro();
    root.classList.add('open');
    if (!greeted) {
      greeted = true;
      var hour = new Date().getHours();
      var hi = hour < 12 ? 'Xayrli tong' : (hour < 18 ? 'Xayrli kun' : 'Xayrli kech');
      addMsg(hi + '! Men Veloce AI maslahatchisiman 👋\nSizga mos avtomobilni tanlashda yordam beraman. Yozing yoki mikrofon tugmasini bosib o\'zbek tilida gapiring.', 'bot');
      elSugg.innerHTML = SUGG_START.map(function (s) {
        return '<button type="button">' + esc(s) + '</button>';
      }).join('');
      Array.prototype.forEach.call(elSugg.querySelectorAll('button'), function (b) {
        b.addEventListener('click', function () { send(b.textContent); });
      });
    }
    setTimeout(function () { elInput.focus(); }, 120);
  }
  function closePanel() {
    root.classList.remove('open');
    stopListening();
    cancelSpeech();
  }

  $('vaiFab').addEventListener('click', openPanel);
  $('vaiCloseBtn').addEventListener('click', closePanel);
  $('vaiSendBtn').addEventListener('click', function () { send(elInput.value); });
  elMic.addEventListener('click', startListening);
  $('vaiStopBtn').addEventListener('click', stopListening);
  elInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); send(elInput.value); }
  });
  $('vaiVoiceBtn').addEventListener('click', function () {
    prefs.voice = !prefs.voice;
    savePrefs();
    this.classList.toggle('on', prefs.voice);
    this.innerHTML = prefs.voice ? I.vol : I.mute;
    if (!prefs.voice) cancelSpeech();
    toastSafe(prefs.voice ? 'Ovozli javob yoqildi' : 'Ovozli javob o\'chirildi');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && root.classList.contains('open')) closePanel();
  });

  /* ============================================================
     13b) SAYTGA KIRGANDA AVTOMATIK SALOMLASHUV
     ------------------------------------------------------------
     Brauzerlar foydalanuvchi biror joyni bosmaguncha ovozni
     bloklaydi. Shuning uchun: avval ovoz bilan urinib ko'ramiz,
     bloklansa — pufakcha matn bo'lib turadi va birinchi bosishda
     o'zi gapiradi.
     ============================================================ */
  var INTRO_FULL = {
    home:    'Veloce saytiga xush kelibsiz! Bu yerda ming ikki yuzdan ortiq premium avtomobilni ijaraga olishingiz yoki sotib olishingiz mumkin. Men Veloce AI maslahatchisiman — o\'zbek tilida gapiring, sizga mos mashinani tanlab beraman.',
    buy:     'Veloce sotuv bo\'limiga xush kelibsiz! Bu yerda tekshirilgan yuzdan ortiq avtomobil sotuvda, narxlar yuz yigirma ming dollardan boshlanadi. Byudjetingizni ayting — mos variantlarni o\'zim filtrlab beraman.',
    brands:  'Veloce brendlar bo\'limiga xush kelibsiz! Qirqdan ortiq premium brend — Porsche, Ferrari, Lamborghini va boshqalar. Qaysi brend qiziqtirsa, menga ayting.',
    journal: 'Veloce jurnaliga xush kelibsiz! Haydash marshrutlari, texnika yangiliklari va bozor tahlillari shu yerda. Savolingiz bo\'lsa, men doim shu yerdaman.'
  };
  var INTRO_SHORT = {
    home:    'Bosh sahifadasiz. Mashina tanlashda yordam kerak bo\'lsa, menga ayting.',
    buy:     'Sotuvdagi avtomobillar bo\'limi. Byudjetingizni ayting — filtrlab beraman.',
    brands:  'Brendlar bo\'limi. Qaysi brend qiziqtiradi?',
    journal: 'Veloce jurnali. Savolingiz bo\'lsa, shu yerdaman.'
  };

  var elIntro = $('vaiIntro'), elIntroText = $('vaiIntroText'),
      elIntroCta = $('vaiIntroCta'), elEq = $('vaiEq');
  var introTimer = null, unarm = null;

  function hideIntro() {
    if (unarm) unarm();
    clearTimeout(introTimer);
    elIntro.classList.remove('show');
    elEq.classList.remove('on');
    cancelSpeech();
  }

  function introSpeak(text) {
    if (isRemoteTts()) elIntroCta.textContent = 'Ovoz tayyorlanmoqda...';
    speak(text, {
      onstart: function () {
        elEq.classList.add('on');
        elIntroCta.textContent = 'Gapiryapman...';
        clearTimeout(introTimer);
        introTimer = setTimeout(hideIntro, 60000);
      },
      onend: function () {
        elEq.classList.remove('on');
        elIntroCta.innerHTML = 'Gaplashish uchun bosing \u2192';
        clearTimeout(introTimer);
        introTimer = setTimeout(hideIntro, 5000);
      }
    });
  }

  /* autoplay bloklansa — birinchi bosishda gapiradi */
  function armFirstGesture(text) {
    elIntroCta.textContent = '🔊 Ovozni eshitish uchun bosing';
    var evs = ['pointerdown', 'keydown', 'touchstart'];
    var fire = function (e) {
      if (unarm) unarm();
      /* widget ichidagi bosishda gapirmaymiz — panel o'zi ochiladi */
      if (e && e.target && root.contains(e.target)) return;
      introSpeak(text);
    };
    unarm = function () {
      evs.forEach(function (ev) { document.removeEventListener(ev, fire, true); });
      unarm = null;
    };
    evs.forEach(function (ev) { document.addEventListener(ev, fire, true); });
    clearTimeout(introTimer);
    introTimer = setTimeout(hideIntro, 25000);
  }

  function runIntro() {
    if (prefs.intro === false) return;
    var first = true;
    try {
      first = !sessionStorage.getItem('veloceAiIntro');
      sessionStorage.setItem('veloceAiIntro', '1');
    } catch (e) {}

    var text = (first ? INTRO_FULL : INTRO_SHORT)[PAGE] || INTRO_FULL.home;
    elIntroText.textContent = text;
    elIntro.classList.add('show');
    introTimer = setTimeout(hideIntro, 16000);

    if (!prefs.voice) return;          // ovoz o'chirilgan — faqat matn ko'rinadi

    /* tashqi TTS bir necha soniya sintez qiladi — shuni ko'rsatamiz */
    if (isRemoteTts()) elIntroCta.textContent = 'Ovoz tayyorlanmoqda...';

    speak(text, {
      onstart: function () {
        elEq.classList.add('on');
        elIntroCta.textContent = 'Gapiryapman...';
        /* gapirish tugaguncha pufakcha yopilmasin */
        clearTimeout(introTimer);
        introTimer = setTimeout(hideIntro, 60000);
      },
      onend: function () {
        elEq.classList.remove('on');
        elIntroCta.innerHTML = 'Gaplashish uchun bosing \u2192';
        clearTimeout(introTimer);
        introTimer = setTimeout(hideIntro, 5000);
      },
      onblocked: function () { armFirstGesture(text); }
    });
  }

  elIntro.addEventListener('click', function (e) {
    if (e.target.id === 'vaiIntroX') return;
    hideIntro();
    openPanel();
  });
  $('vaiIntroX').addEventListener('click', function (e) {
    e.stopPropagation();
    hideIntro();
  });

  /* ovozlar ro'yxati yuklangach ishga tushiramiz (uz/tr ovozi topilishi uchun) */
  function startIntro() {
    if (q) return;                     // ?ai=... demo rejimida takrorlamaymiz
    if (document.hidden) {             // fon tabda ochilsa — ko'rinadigan bo'lganda
      document.addEventListener('visibilitychange', function once() {
        document.removeEventListener('visibilitychange', once);
        setTimeout(runIntro, 600);
      });
      return;
    }
    setTimeout(runIntro, 1200);
  }

  /* ============================================================
     14) OCHIQ API — kengaytirish uchun
     ============================================================
     Haqiqiy LLM (masalan Claude API) ga ulash uchun BACKEND proxy
     kerak — API kalit hech qachon brauzerga qo'yilmaydi:

       VeloceAI.connectEndpoint('/api/ai-chat');

     Yoki o'zingiz funksiya bering:

       VeloceAI.connect(async (text, ctx) => {
         const r = await fetch('/api/ai-chat', {
           method:'POST', headers:{'Content-Type':'application/json'},
           body: JSON.stringify({ message:text, context:ctx })
         });
         return (await r.json()).reply;   // o'zbekcha matn
       });

     Xatolik bo'lsa — lokal dvigatel avtomatik zaxira bo'lib ishlaydi.
     ============================================================ */
  var api = {
    _remote: null,
    open: openPanel,
    close: closePanel,
    ask: function (t) { openPanel(); send(t); },
    speak: speak,
    analyze: analyze,
    answer: function (t) { return respond(analyze(t)); },
    recommend: function (t) { return recommend(analyze(t), 3); },
    connect: function (fn) { if (typeof fn === 'function') api._remote = fn; },
    connectEndpoint: function (url, opts) {
      opts = opts || {};
      api._remote = function (text, ctx) {
        return fetch(url, {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {}),
          body: JSON.stringify({ message: text, context: ctx, lang: 'uz' })
        })
        .then(function (r) { return r.json(); })
        .then(function (d) { return d.reply || d.text || d.message; });
      };
    },
    disconnect: function () { api._remote = null; },
    /* saytga kirgandagi avtomatik salomlashuvni yoqish/o'chirish */
    setIntro: function (on) { prefs.intro = !!on; savePrefs(); },

    /* ---- ovoz (TTS) sozlamalari ----
       VeloceAI.voice.use('proxy',  { url:'/api/tts' })                  // tavsiya etiladi
       VeloceAI.voice.use('aisha',  { apiKey:'...', mood:'Cheerful' })   // o'zbek TTS, to'g'ridan-to'g'ri
       VeloceAI.voice.use('azure',  { key:'...', region:'westeurope', voice:'uz-UZ-SardorNeural' })
       VeloceAI.voice.use('browser')                                     // zaxira
       VeloceAI.voice.test()                                             // sinab ko'rish       */
    voice: {
      use: function (provider, cfg) {
        cancelSpeech();
        ttsCfg = Object.assign({ provider: provider || 'browser' }, cfg || {});
        ttsCache = {};
        if (cfg && cfg.remember) { prefs.tts = ttsCfg; savePrefs(); }
        return ttsCfg.provider;
      },
      current: function () { return ttsCfg.provider; },
      forget: function () { prefs.tts = null; savePrefs(); },
      test: function (t) {
        var saved = prefs.voice;
        prefs.voice = true;
        speak(t || 'Assalomu alaykum! Men Veloce AI maslahatchisiman.', {
          onstart: function () { console.log('[Veloce AI] ovoz ijro etilmoqda —', ttsCfg.provider); },
          onerror: function (e) { console.warn('[Veloce AI] ovoz xatosi:', e); }
        });
        prefs.voice = saved;
      }
    },
    playIntro: function () { hideIntro(); prefs.intro = true; runIntro(); }
  };
  window.VeloceAI = api;

  if (window.VELOCE_AI_ENDPOINT) api.connectEndpoint(window.VELOCE_AI_ENDPOINT);

  /* ?ai=open — taqdimot/demo uchun panelni avtomatik ochish
     (masalan: index.html?ai=open yoki index.html?ai=Menga+sport+mashina+tavsiya+qiling) */
  var q = decodeURIComponent((location.search.match(/[?&]ai=([^&]*)/) || [])[1] || '').replace(/\+/g, ' ');
  if (q) {
    setTimeout(function () {
      openPanel();
      if (q !== 'open' && q !== '1') setTimeout(function () { send(q); }, 700);
    }, 500);
  }

  startIntro();

  
})();
