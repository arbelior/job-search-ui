// app.js
(() => {
    const micBtn       = document.getElementById('micBtn');
    const clearBtn     = document.getElementById('btnClear');
    const searchBtn    = document.getElementById('searchBtn');
    const resultArea   = document.getElementById('result');
    const errorMsg     = document.getElementById('errorMsg');
    const appLoader    = document.getElementById('appLoader');
  
    // שפה (דסקטופ + מובייל)
    const langNative      = document.getElementById('langNative');
    const langTrigger     = document.getElementById('langTrigger');
    const langTriggerText = document.getElementById('langTriggerText');
    const langModal       = document.getElementById('langModal');
    const langClose       = document.getElementById('langClose');
  
    // אוטוקומפליט
    const acList = document.getElementById('acList');
    const acWrap = document.querySelector('.ac-wrap');
  
    // כתובות (כפי שנתת)
    const ANALYZE_URL = "https://localhost:44340/analyze";
    const JOBS_API    = "http://docker.bezeq.com:5000/api/carrer/GetActiveJobs";
    const FORM_URL    = "https://www.bezeq.co.il/career/jobs/form/";
  
    // מגבלות
    const MAX_SEARCH_LEN  = 100;
    const SOFT_WARN_MS    = 15000;
    const HARD_CAP_MS     = 20000;
    const MAX_SUGGESTIONS = 8;
  
    // סטטוס בחירה מה־dropdown (טלמטריה בלבד; הניווט לא תלוי בזה)
    let lastSelect = { fromList: false, orderId: null };
  
    // ===== Loader helpers (אפליקציה) =====
    function showAppLoader(show){
      appLoader?.classList.toggle('show', !!show);
      document.body.classList.toggle('no-scroll', !!show);
    }
  
    // ===== טעינת משרות (ללא jQuery) =====
    let JOBS = [];
    loadJobsFromApi();
  
    async function loadJobsFromApi() {
      try {
        const res = await fetch(JOBS_API, { method: 'GET' });
        if (!res.ok) {
          const t = await res.text().catch(()=> '');
          throw new Error(`HTTP ${res.status} ${t}`);
        }
        const data = await res.json();
        const list = Array.isArray(data)        ? data
                   : Array.isArray(data?.data)  ? data.data
                   : Array.isArray(data?.Data)  ? data.Data
                   : Array.isArray(data?.result)? data.result
                   : [];
  
        JOBS = list.map(x => ({
          orderId: x?.order_id ?? x?.orderId ?? x?.OrderId ?? null,
          jobName: (x?.description ?? x?.jobName ?? x?.JobName ?? '').toString().trim()
        })).filter(j => j.orderId != null && j.jobName.length > 0);
      } catch (err) {
        console.error('שגיאה בטעינת משרות מה-API:', err);
        // אם הדף ב-HTTPS וה-API ב-HTTP — Mixed Content יחסם.
      }
    }
  
    // ===== מיפוי EN→HE =====
    const EN_TO_HE_KEYBOARD = {
      'q':'/', 'w':"'", 'e':'ק', 'r':'ר', 't':'א', 'y':'ט', 'u':'ו', 'i':'ן', 'o':'ם', 'p':'פ',
      'a':'ש','s':'ד','d':'ג','f':'כ','g':'ע','h':'י','j':'ח','k':'ל','l':'ך',';':'ף',
      'z':'ז','x':'ס','c':'ב','v':'ה','b':'נ','n':'מ','m':'צ',',':'ת','.':'ץ','/':'.'
    };
    const hasLatin = s => /[A-Za-z]/.test(s||"");
    const mapEnToHe = (s="") => {
      let out = "";
      for (const ch of s) out += EN_TO_HE_KEYBOARD[ch.toLowerCase()] ?? ch;
      return out;
    };
    const norm = s => (s||"").toLowerCase().normalize('NFKC').trim();
  
    // מצב אוטוקומפליט
    let acIndex = -1;
    let CURRENT_SUGGESTIONS = [];
  
    function filterJobs(q){
      const raw = q || "";
      const candidates = new Map();
  
      const pushMatches = needle => {
        const n = norm(needle);
        if (!n) return;
        for (const j of JOBS) {
          const titleN = norm(j.jobName);
          if (titleN.includes(n) && !candidates.has(j.jobName)) {
            candidates.set(j.jobName, j);
            if (candidates.size >= MAX_SUGGESTIONS) break;
          }
        }
      };
  
      if (hasLatin(raw)) pushMatches(mapEnToHe(raw));
      pushMatches(raw);
  
      return Array.from(candidates.values()).slice(0, MAX_SUGGESTIONS);
    }
  
    function renderSuggestions(list){
      acList.innerHTML = '';
      acIndex = -1;
      if (!list.length){
        acList.classList.remove('show');
        resultArea.setAttribute('aria-expanded','false');
        return;
      }
      for (let i=0;i<list.length;i++){
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = list[i].jobName;
        btn.setAttribute('role','option');
        btn.dataset.index = i;
        btn.addEventListener('click', () => chooseSuggestion(i, list));
        li.appendChild(btn);
        acList.appendChild(li);
      }
      acList.classList.add('show');
      resultArea.setAttribute('aria-expanded','true');
    }
  
    function chooseSuggestion(i, list){
      const item = list[i];
      if (!item) return;
      resultArea.value = item.jobName;
      lastSelect = { fromList: true, orderId: item.orderId }; // טריגר טלמטריה
      hideSuggestions();
      if (errorMsg.textContent === "❌ טקסט החיפוש ארוך מדי") errorMsg.textContent = "";
      updateButtonsState();
    }
  
    function hideSuggestions(){
      acList.classList.remove('show');
      resultArea.setAttribute('aria-expanded','false');
      acIndex = -1;
    }
  
    function highlightSuggestion(){
      [...acList.querySelectorAll('button')].forEach((b,idx)=>{
        if (idx === acIndex){ b.classList.add('selected'); b.scrollIntoView({block:'nearest'}); }
        else b.classList.remove('selected');
      });
    }
  
    function updateAutocomplete(){
      const q = resultArea.value;
      const list = filterJobs(q);
      CURRENT_SUGGESTIONS = list;            // <<< נשמר למאזין המקלדת
      renderSuggestions(list);
    }
  
    // הקלדה → איפוס דגל בחירה
    resultArea.addEventListener('input', () => {
      lastSelect = { fromList: false, orderId: null };
      const len = resultArea.value.trim().length;
      if (len <= MAX_SEARCH_LEN && errorMsg.textContent === "❌ טקסט החיפוש ארוך מדי") {
        errorMsg.textContent = "";
      }
      updateButtonsState();
      updateAutocomplete();
    });
  
    // סגירת הצעות בלחיצה מחוץ
    document.addEventListener('click', (e)=>{
      if (!acWrap.contains(e.target)) hideSuggestions();
    });
  
    // ==== מאזין מקלדת יחיד לאינפוט ====
    resultArea.addEventListener('keydown', (e) => {
      const listOpen = acList.classList.contains('show');
      if (listOpen) {
        // עצור bubbling וגם default כדי שלא יופעל מאזין נוסף
        if (['ArrowDown','ArrowUp','Enter','Escape','Tab'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        }
  
        const list = CURRENT_SUGGESTIONS;
  
        if (e.key === 'ArrowDown') {
          if (list.length) {
            acIndex = Math.min(acIndex + 1, list.length - 1);
            highlightSuggestion();
          }
          return;
        }
        if (e.key === 'ArrowUp') {
          if (list.length) {
            acIndex = Math.max(acIndex - 1, 0);
            highlightSuggestion();
          }
          return;
        }
        if (e.key === 'Enter') {
          if (acIndex >= 0) {
            chooseSuggestion(acIndex, list); // מגדיר fromList=true + orderId
            doSearch();                      // מריץ חיפוש מיד אחרי הבחירה
          }
          return;
        }
        if (e.key === 'Escape' || e.key === 'Tab') {
          hideSuggestions();
          return;
        }
        return;
      }
  
      // כשהרשימה סגורה: Enter מריץ חיפוש על הטקסט
      if (e.key === 'Enter') {
        e.preventDefault();
        doSearch();
      }
    });
  
    // ===== זיהוי דיבור =====
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) { micBtn.disabled = true; }
    let recognizing = false, recognition, heardSomething = false;
    let noSpeechTimer = null, silenceTimer = null, softWarnTimer = null, hardCapTimer = null;
  
    function clearTimers() {
      if (noSpeechTimer) { clearTimeout(noSpeechTimer); noSpeechTimer = null; }
      if (silenceTimer)  { clearTimeout(silenceTimer);  silenceTimer  = null; }
      if (softWarnTimer) { clearTimeout(softWarnTimer); softWarnTimer = null; }
      if (hardCapTimer)  { clearTimeout(hardCapTimer);  hardCapTimer  = null; }
    }
    const armNoSpeechTimer = () => {
      if (noSpeechTimer) clearTimeout(noSpeechTimer);
      noSpeechTimer = setTimeout(() => {
        if (!heardSomething && recognizing) stopRecognition();
      }, 2000);
    };
    const armSilenceTimer = () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        if (heardSomething && recognizing) stopRecognition();
      }, 5000);
    };
    const armRecordTimers = () => {
      softWarnTimer = setTimeout(() => {
        if (recognizing) errorMsg.textContent = "הזמן המותר להקלטה הינו עד 15 שניות";
      }, SOFT_WARN_MS);
      hardCapTimer = setTimeout(() => {
        if (recognizing) stopRecognition();
      }, HARD_CAP_MS);
    };
  
    let currentLang = langNative.value;
    const syncTriggerFromSelect = () => {
      langTriggerText.textContent = langNative.options[langNative.selectedIndex].text;
    };
    syncTriggerFromSelect();
    langNative.addEventListener('change', () => {
      currentLang = langNative.value; syncTriggerFromSelect();
    });
    function openLangModal() {
      langModal.classList.add('open');
      langModal.setAttribute('aria-hidden', 'false');
      langTrigger.setAttribute('aria-expanded', 'true');
    }
    function closeLangModal() {
      langModal.classList.remove('open');
      langModal.setAttribute('aria-hidden', 'true');
      langTrigger.setAttribute('aria-expanded', 'false');
    }
    if (langTrigger) langTrigger.addEventListener('click', openLangModal);
    if (langClose)   langClose.addEventListener('click', closeLangModal);
    if (langModal) {
      langModal.addEventListener('click', (e) => {
        if (e.target.dataset && e.target.dataset.close) closeLangModal();
      });
      langModal.querySelectorAll('.lang-list button[data-value]').forEach(btn => {
        btn.addEventListener('click', () => {
          currentLang = btn.dataset.value;
          langNative.value = currentLang;
          syncTriggerFromSelect();
          closeLangModal();
        });
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && langModal && langModal.classList.contains('open')) closeLangModal();
    });
  
    function initRecognition() {
      if (!SpeechRec) return;
      recognition = new SpeechRec();
      recognition.lang = currentLang;
      recognition.continuous = true;
      recognition.interimResults = true;
  
      recognition.onstart = () => {
        recognizing = true;
        micBtn.classList.add('listening');
        micBtn.setAttribute('aria-pressed', 'true');
        resultArea.value = "";
        errorMsg.textContent = "";
        hideSuggestions();
        updateButtonsState();
  
        heardSomething = false;
        clearTimers();
        armNoSpeechTimer();
        armRecordTimers();
      };
  
      recognition.onresult = (event) => {
        let finalText = resultArea.value.trim();
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0].transcript.trim();
          if (txt) {
            heardSomething = true;
            armSilenceTimer();
            if (noSpeechTimer) { clearTimeout(noSpeechTimer); noSpeechTimer = null; }
          }
          if (res.isFinal) {
            finalText = (finalText ? finalText + " " : "") + txt;
            finalText = finalText.trim();
          }
        }
        resultArea.value = finalText;
        if (finalText.length <= MAX_SEARCH_LEN && errorMsg.textContent === "❌ טקסט החיפוש ארוך מדי") {
          errorMsg.textContent = "";
        }
        updateButtonsState();
        updateAutocomplete();
      };
  
      recognition.onerror = finishSessionUI;
      recognition.onend   = finishSessionUI;
    }
  
    function finishSessionUI() {
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      recognizing = false;
      clearTimers();
      updateButtonsState();
    }
    function startRecognition() {
      if (!recognition) initRecognition();
      if (!recognition) return;
      recognition.lang = currentLang;
      try { recognition.start(); } catch (err) { console.error('recognition.start error:', err); }
    }
    function stopRecognition() {
      if (recognition && recognizing) {
        clearTimers();
        recognition.stop();
      }
    }
  
    micBtn.addEventListener('click', () => {
      if (recognizing) stopRecognition();
      else startRecognition();
    });
  
    clearBtn.addEventListener('click', () => {
      resultArea.value = "";
      errorMsg.textContent = "";
      hideSuggestions();
      lastSelect = { fromList: false, orderId: null };
      updateButtonsState();
    });
  
    // ===== חיפוש =====
    searchBtn.addEventListener('click', doSearch);
  
    async function doSearch(){
      const q = resultArea.value.trim();
      if (!q) return;
  
      if (q.length > MAX_SEARCH_LEN) {
        errorMsg.textContent = "❌ טקסט החיפוש ארוך מדי";
        return;
      }
  
      // פותחים מיד טאב חדש עם לואדר — כדי לא להיחסם ע"י הדפדפן
      const child = window.open('', '_blank');
      if (child) {
        child.document.open();
        child.document.write(getChildLoaderHtml());
        child.document.close();
      } else {
        console.warn('Popup was blocked. Falling back to same-tab navigation.');
      }
  
      errorMsg.textContent = "מחפש…";
      searchBtn.disabled = true;
      showAppLoader(true);
  
      try {
        const opts = {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify(q) // תמיד טקסט, כמו מקודם
        };
        // אם נבחרה משרה מהרשימה — טלמטריה בכותרות (לא משפיע על הניווט)
        if (lastSelect.fromList && lastSelect.orderId != null) {
          opts.headers['X-Is-Select']   = 'true';
          opts.headers['X-OrderId']     = String(lastSelect.orderId);
          opts.headers['X-Description'] = '';
        }
  
        const resp = await fetch(ANALYZE_URL, opts);
        const raw = await resp.text();
        let payload = null;
        try { payload = JSON.parse(raw); } catch {}
  
        if (!resp.ok) {
          const code = payload?.errorcode ?? payload?.errorCode ?? null;
          const msg  = (code === "LTS")
            ? "הטקסט או ההקלטה שהוזנה הינה ארוכה מדי"
            : "שגיאה בקריאה ל־analyze";
          showChildError(child, msg);
          errorMsg.textContent = msg;
          return;
        }
  
        const arr = Array.isArray(payload) ? payload
                  : Array.isArray(payload?.data) ? payload.data
                  : [];
        const orderIds = arr
          .map(i => i?.orderId ?? i?.OrderId ?? i?.order_id)
          .filter(v => v !== undefined && v !== null && String(v).trim() !== '')
          .map(v => String(v).trim());
  
        if (!orderIds.length) {
          const msg = "לא נמצאו משרות עבור התוכן שהוזן";
          showChildError(child, msg);
          errorMsg.textContent = msg;
          return;
        }
  
        const jobsParam = encodeURIComponent(orderIds.join(','));
        const targetUrl = `${FORM_URL}?jobs=${jobsParam}`;
  
        if (child && !child.closed) {
          child.location.replace(targetUrl);
        } else {
          window.open(targetUrl, '_blank', 'noopener,noreferrer');
        }
  
        errorMsg.textContent = "";
      } catch (e) {
        console.error('analyze error:', e);
        const msg = "שגיאה בקריאה ל־analyze";
        showChildError(child, msg);
        errorMsg.textContent = msg;
      } finally {
        searchBtn.disabled = false;
        showAppLoader(false);
      }
    }
  
    // HTML של לואדר בטאב החדש
    function getChildLoaderHtml(){
      return `
  <!doctype html>
  <html lang="he" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>מחפש משרות…</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      :root { color-scheme: light dark; }
      html,body{height:100%;}
      body{margin:0;display:flex;align-items:center;justify-content:center;background:#0b1222;font-family:system-ui,Arial,sans-serif;}
      .box{display:flex;flex-direction:column;align-items:center;gap:14px;color:#fff;text-align:center;padding:20px;}
      .spinner{width:64px;height:64px;border:4px solid #e2e8f0;border-top-color:#4f7cff;border-radius:50%;animation:spin 1s linear infinite;}
      @keyframes spin{to{transform:rotate(360deg)}}
      .txt{font-weight:800;letter-spacing:.3px}
    </style>
  </head>
  <body>
    <div class="box">
      <div class="spinner" aria-label="טוען"></div>
      <div class="txt">מחפש משרות עבורך…</div>
    </div>
  </body>
  </html>`;
    }
  
    function showChildError(child, msg){
      if (!child || child.closed) return;
      child.document.open();
      child.document.write(`
  <!doctype html>
  <html lang="he" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>שגיאה</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      :root { color-scheme: light dark; }
      html,body{height:100%;}
      body{margin:0;display:flex;align-items:center;justify-content:center;background:#0b1222;font-family:system-ui,Arial,sans-serif;}
      .box{display:flex;flex-direction:column;align-items:center;gap:12px;color:#fff;text-align:center;padding:20px;}
      .err{color:#ffd2d2;font-weight:700}
      .btn{background:#e5e7eb;color:#111;padding:8px 14px;border:none;border-radius:10px;cursor:pointer}
    </style>
  </head>
  <body>
    <div class="box">
      <div class="err">${escapeHtml(msg)}</div>
      <button class="btn" onclick="window.close()">סגור</button>
    </div>
  </body>
  </html>`);
      child.document.close();
    }
  
    function escapeHtml(s=''){
      return s.replace(/[&<>"']/g, ch => ({
        '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
      }[ch]));
    }
  
    function updateButtonsState() {
      const hasText = resultArea.value.trim().length > 0;
      clearBtn.disabled  = !hasText;
      searchBtn.disabled = !hasText;
    }
  })();
  