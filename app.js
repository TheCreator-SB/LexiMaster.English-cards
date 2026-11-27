/* ============================================================
   LEXIMASTER
   OFFLINE-FIRST VOCABULARY APPLICATION
   ============================================================ */

const STORAGE_KEY = "leximaster_database_v1";
const PROGRESS_KEY = "leximaster_progress_v1";

const $ = selector => document.querySelector(selector);

let INITIAL_WORDS = [];

const todayISO = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth()+1).padStart(2,"0");
    const day = String(d.getDate()).padStart(2,"0");
    return `${y}-${m}-${day}`;
};

const addDays = (dateString, days) => {
    const d = new Date(dateString + "T00:00:00");
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth()+1).padStart(2,"0");
    const day = String(d.getDate()).padStart(2,"0");
    return `${y}-${m}-${day}`;
};

const uid = () =>
    "w_" +
    Date.now().toString(36) +
    Math.random().toString(36).slice(2,8);

function escapeHTML(value){
    return String(value ?? "")
        .replaceAll("&","&amp;")
        .replaceAll("<","&lt;")
        .replaceAll(">","&gt;")
        .replaceAll('"',"&quot;")
        .replaceAll("'", "&#039;");
}
/* ============================================================
   EXPORT / IMPORT
   ============================================================ */

$("#exportData").addEventListener("click",()=>{
    const data = { version:1, exportedAt:new Date().toISOString(), database, progress };
    const blob = new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leximaster-backup-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("تم تصدير النسخة الاحتياطية.");
});

$("#importDataBtn").addEventListener("click",()=>{
    $("#importData").click();
});

$("#importData").addEventListener("change",event=>{
    const file = event.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = ()=>{
        try{
            const data = JSON.parse(reader.result);
            if(!Array.isArray(data.database)){ throw new Error("Invalid file"); }
            database = data.database.map(normalizeWord);
            progress = data.progress || {};
            saveDatabase();
            saveProgress();
            renderDashboard();
            renderLibrary();
            showToast("تم استيراد البيانات بنجاح.");
        }catch(error){
            showToast("ملف النسخة الاحتياطية غير صالح.");
        }
        event.target.value = "";
    };
    reader.readAsText(file);
});

/* ============================================================
   RESET PROGRESS
   ============================================================ */

$("#resetProgress").addEventListener("click",()=>{
    const confirmed = confirm("هل تريد حذف جميع بيانات التقدم وإعادة كل البطاقات كجديدة؟");
    if(!confirmed) return;
    progress = {};
    saveProgress();
    renderDashboard();
    renderLibrary();
    showToast("تمت إعادة ضبط التقدم.");
});

/* ============================================================
   RESTORE ORIGINAL DATABASE
   ============================================================ */

$("#restoreDefaults").addEventListener("click",()=>{
    const confirmed = confirm("سيؤدي هذا إلى حذف البطاقات التي أضفتها والتعديلات الحالية. هل تريد المتابعة؟");
    if(!confirmed) return;
    database = INITIAL_WORDS.map(normalizeWord);
    progress = {};
    saveDatabase();
    saveProgress();
    renderDashboard();
    renderLibrary();
    showToast("تمت استعادة قاعدة البيانات الأصلية.");
});

/* ============================================================
   TOAST
   ============================================================ */

let toastTimer = null;

function showToast(message){
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=>{
        toast.classList.remove("show");
    },2600);
}

/* ============================================================
   KEYBOARD SHORTCUTS
   ============================================================ */

document.addEventListener("keydown",event=>{
    const activePage = document.querySelector(".page.active");
    if(!activePage) return;
    if(activePage.id !== "study") return;
    if(event.key === " "){
        const target = event.target.tagName;
        if(target !== "INPUT" && target !== "TEXTAREA"){
            event.preventDefault();
            const card = $("#activeFlashcard");
            if(card && !card.classList.contains("flipped")){ flipCard(); }
        }
    }
    if(event.key.toLowerCase() === "h"){
        const button = document.querySelector('[data-rating="hard"]');
        if(button && $("#ratingArea")?.classList.contains("show")){ rateCurrentCard("hard"); }
    }
    if(event.key.toLowerCase() === "g"){
        const button = document.querySelector('[data-rating="good"]');
        if(button && $("#ratingArea")?.classList.contains("show")){ rateCurrentCard("good"); }
    }
    if(event.key.toLowerCase() === "e"){
        const button = document.querySelector('[data-rating="easy"]');
        if(button && $("#ratingArea")?.classList.contains("show")){ rateCurrentCard("easy"); }
    }
});

/* ============================================================
   DAILY DATE CHANGE HANDLING
   ============================================================ */

let lastKnownDate = todayISO();

setInterval(()=>{
    const currentDate = todayISO();
    if(currentDate !== lastKnownDate){
        lastKnownDate = currentDate;
        renderDashboard();
        const activePage = document.querySelector(".page.active");
        if(activePage?.id === "study"){ startStudySession(); }
    }
},60000);

/* ============================================================
   INITIAL RENDER
   ============================================================ */

async function init(){
    try{
        database = await getDatabase();
        progress = getProgress();
        renderDashboard();
        renderLibrary();
        console.log("LexiMaster loaded:", database.length, "cards");
    }catch(error){
        console.error("Initialization error:", error);
        showToast("حدث خطأ أثناء تحميل البيانات.");
    }
}

init();
/* ============================================================
   LIBRARY
   ============================================================ */

function renderLibrary(){
    const query = $("#searchInput").value.trim().toLowerCase();
    const pos = $("#posFilter").value;
    let words = database.filter(word=>{
        const searchable = `${word.word} ${word.meaning1} ${word.meaning2}`.toLowerCase();
        const matchesQuery = !query || searchable.includes(query);
        const matchesPos = pos === "all" || word.pos === pos;
        return matchesQuery && matchesPos;
    });
    const grid = $("#libraryGrid");
    if(words.length === 0){
        grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><div class="empty-icon">⌕</div>لا توجد كلمات مطابقة.</div>`;
        return;
    }
    grid.innerHTML = words.map(word=>{
        const p = getCardProgress(word.id);
        let status = "بطاقة جديدة";
        if(p.nextReview){ status = `المراجعة القادمة: ${p.nextReview}`; }
        return `<article class="word-card"><div class="word-head"><div><div class="word-name">${escapeHTML(word.word)}</div><div class="word-pos">${escapeHTML(word.pos)}</div></div><button class="small-btn" style="max-width:45px" onclick="speak('${escapeHTML(word.word).replaceAll("'","\\'")}')">🔊</button></div><div class="word-meanings"><div><strong>1.</strong> ${escapeHTML(word.meaning1)}</div><div><strong>2.</strong> ${escapeHTML(word.meaning2)}</div></div><div class="word-status">${status}</div><div class="word-actions"><button class="small-btn" onclick="editWord('${word.id}')">تعديل</button><button class="small-btn" onclick="deleteWord('${word.id}')">حذف</button></div></article>`;
    }).join("");
}

$("#searchInput").addEventListener("input", renderLibrary);
$("#posFilter").addEventListener("change", renderLibrary);

/* ============================================================
   CRUD MODAL
   ============================================================ */

function openAddModal(){
    $("#modalTitle").textContent = "إضافة بطاقة جديدة";
    $("#editId").value = "";
    $("#wordForm").reset();
    $("#wordModal").classList.add("show");
    setTimeout(()=>{ $("#word").focus(); },100);
}

function openEditModal(word){
    $("#modalTitle").textContent = "تعديل البطاقة";
    $("#editId").value = word.id;
    $("#word").value = word.word;
    $("#pos").value = word.pos;
    $("#meaning1").value = word.meaning1;
    $("#meaning2").value = word.meaning2;
    $("#example").value = word.example;
    $("#exampleAr").value = word.exampleAr;
    $("#wordModal").classList.add("show");
}

function editWord(id){
    const word = database.find(item=>item.id === id);
    if(word){ openEditModal(word); }
}

function deleteWord(id){
    const word = database.find(item=>item.id === id);
    if(!word) return;
    const confirmed = confirm(`هل تريد حذف كلمة "${word.word}"؟`);
    if(!confirmed) return;
    database = database.filter(item=>item.id !== id);
    delete progress[id];
    saveDatabase();
    saveProgress();
    renderLibrary();
    renderDashboard();
    showToast("تم حذف البطاقة.");
}

$("#wordForm").addEventListener("submit",event=>{
    event.preventDefault();
    const editId = $("#editId").value.trim();
    const payload = {
        word:$("#word").value.trim(),
        pos:$("#pos").value,
        meaning1:$("#meaning1").value.trim(),
        meaning2:$("#meaning2").value.trim(),
        example:$("#example").value.trim(),
        exampleAr:$("#exampleAr").value.trim()
    };
    if(!payload.word || !payload.meaning1 || !payload.meaning2 || !payload.example || !payload.exampleAr){
        showToast("يرجى إكمال جميع الحقول.");
        return;
    }
    if(editId){
        const index = database.findIndex(item=>item.id === editId);
        if(index !== -1){
            database[index] = { ...database[index], ...payload };
        }
        showToast("تم تعديل البطاقة.");
    }else{
        const newWord = normalizeWord(payload);
        database.unshift(newWord);
        showToast("تمت إضافة البطاقة.");
    }
    saveDatabase();
    closeModal();
    renderLibrary();
    renderDashboard();
});

function closeModal(){
    $("#wordModal").classList.remove("show");
}

$("#closeModal").addEventListener("click", closeModal);
$("#cancelModal").addEventListener("click", closeModal);
$("#wordModal").addEventListener("click",event=>{
    if(event.target === $("#wordModal")){ closeModal(); }
});
/* ============================================================
   STUDY ENGINE
   ============================================================ */

let studyQueue = [];
let currentStudyIndex = 0;
let currentStudyWord = null;

function startStudySession(){
    studyQueue = getDueWords();
    currentStudyIndex = 0;
    renderStudyCard();
}

function renderStudyCard(){
    const container = $("#studyCardContainer");
    if(studyQueue.length === 0){
        container.innerHTML = `<div class="panel empty"><div class="empty-icon">🎉</div><h2 style="color:white;margin:0 0 10px">انتهت مراجعة اليوم</h2><p>لا توجد بطاقات مستحقة حالياً. يمكنك العودة لاحقاً لمتابعة المراجعة.</p><button class="btn btn-primary" onclick="showPage('dashboard')">العودة للوحة التحكم</button></div>`;
        $("#studyProgressText").textContent = "0 / 0";
        $("#studyDueText").textContent = "0 مستحقة";
        $("#studyProgressBar").style.width = "100%";
        return;
    }
    currentStudyWord = studyQueue[currentStudyIndex];
    const total = studyQueue.length;
    $("#studyProgressText").textContent = `${currentStudyIndex + 1} / ${total}`;
    $("#studyDueText").textContent = `${total - currentStudyIndex} متبقية`;
    $("#studyProgressBar").style.width = `${(currentStudyIndex / total) * 100}%`;
    const word = currentStudyWord;
    container.innerHTML = `<div class="flashcard" id="activeFlashcard"><div class="card-inner"><div class="card-face"><div class="card-number">بطاقة ${currentStudyIndex + 1}</div><div class="keyword">${escapeHTML(word.word)}</div><div class="pos">${escapeHTML(word.pos)}</div><div class="card-actions"><button class="btn btn-blue" id="speakWord">🔊 نطق الكلمة</button><button class="btn btn-primary" id="flipCard">↻ قلب البطاقة</button></div></div><div class="card-face card-back"><div class="card-number">معنى الكلمة</div><div class="meaning-grid"><div class="meaning"><div class="meaning-number">المعنى الأول</div><div class="meaning-text">${escapeHTML(word.meaning1)}</div></div><div class="meaning"><div class="meaning-number">المعنى الثاني</div><div class="meaning-text">${escapeHTML(word.meaning2)}</div></div></div><div class="example"><div class="example-en">${escapeHTML(word.example)}</div><div class="example-ar">${escapeHTML(word.exampleAr)}</div></div><div class="card-actions"><button class="btn btn-blue" id="speakExample">🔊 نطق المثال</button></div><div class="rating" id="ratingArea"><button class="hard" data-rating="hard">🔴 صعب<small>غداً</small></button><button class="good" data-rating="good">🟢 جيد<small>بعد 3 أيام</small></button><button class="easy" data-rating="easy">🔵 سهل جداً<small>بعد 5 أيام</small></button></div></div></div></div>`;
    $("#flipCard").addEventListener("click",flipCard);
    $("#activeFlashcard").addEventListener("dblclick",event=>{
        if(event.button === 0){
            event.preventDefault();
            flipCard();
        }
    });
    $("#speakWord").addEventListener("click",()=>{ speak(word.word); });
    $("#speakExample").addEventListener("click",()=>{ speak(word.example); });
    document.querySelectorAll("[data-rating]").forEach(button=>{
        button.addEventListener("click",()=>{ rateCurrentCard(button.dataset.rating); });
    });
}

function flipCard(){
    const card = $("#activeFlashcard");
    if(!card) return;
    card.classList.add("flipped");
    setTimeout(()=>{
        const rating = $("#ratingArea");
        if(rating){ rating.classList.add("show"); }
    },350);
}

function rateCurrentCard(rating){
    if(!currentStudyWord) return;
    scheduleWord(currentStudyWord.id,rating);
    const card = $("#activeFlashcard");
    if(card){
        card.style.transition = "opacity .25s, transform .25s";
        card.style.opacity = "0";
        card.style.transform = "translateX(-35px) scale(.97)";
    }
    setTimeout(()=>{
        currentStudyIndex++;
        renderStudyCard();
        renderDashboard();
    },260);
}

/* ============================================================
   SPEECH API
   ============================================================ */

function speak(text){
    if(!("speechSynthesis" in window)){
        showToast("المتصفح لا يدعم النطق الصوتي.");
        return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = .88;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
}
/* ============================================================
   DASHBOARD
   ============================================================ */

function getDueWords(){
    return database.filter(isDue);
}

function getMasteredCount(){
    return database.filter(word=>{
        const p = getCardProgress(word.id);
        return p.repetitions >= 3 && p.rating === "easy";
    }).length;
}

function renderDashboard(){
    const due = getDueWords();
    const mastered = getMasteredCount();
    const total = database.length;
    const progressPercent = total === 0 ? 0 : Math.round((mastered / total) * 100);
    $("#statTotal").textContent = total;
    $("#statDue").textContent = due.length;
    $("#statMastered").textContent = mastered;
    $("#statProgress").textContent = progressPercent + "%";
    const list = $("#todayList");
    if(due.length === 0){
        list.innerHTML = `<div class="empty" style="padding:35px 10px"><div class="empty-icon">✓</div><div>لا توجد بطاقات مستحقة الآن.</div></div>`;
        return;
    }
    list.innerHTML = due.slice(0,8).map(word=>{
        const p = getCardProgress(word.id);
        return `<div class="today-item"><div><strong>${escapeHTML(word.word)}</strong><div style="color:#8493aa;font-size:11px;margin-top:3px">${escapeHTML(word.pos)}</div></div><span class="badge ${p.repetitions ? "badge-due" : "badge-new"}">${p.repetitions ? "مراجعة" : "جديدة"}</span></div>`;
    }).join("");
}
function getCardProgress(id){
    if(!progress[id]){
        progress[id] = {
            repetitions:0,
            lastReviewed:null,
            nextReview:null,
            rating:null
        };
    }

    return progress[id];
}

function isDue(word){
    const p = getCardProgress(word.id);

    if(!p.nextReview){
        return true;
    }

    return p.nextReview <= todayISO();
}

function scheduleWord(wordId,rating){
    const p = getCardProgress(wordId);

    const intervals = {
        hard:1,
        good:3,
        easy:5
    };

    const days = intervals[rating];

    p.repetitions += 1;
    p.lastReviewed = todayISO();
    p.nextReview = addDays(todayISO(),days);
    p.rating = rating;

    saveProgress();
}

/* ============================================================
   NAVIGATION
   ============================================================ */

const PAGE_TITLES = {
    dashboard:"لوحة التحكم",
    study:"جلسة المراجعة",
    library:"مكتبة الكلمات",
    settings:"الإعدادات والبيانات"
};

function showPage(page){

    document.querySelectorAll(".page").forEach(p=>{
        p.classList.remove("active");
    });

    const target = document.getElementById(page);

    if(target){
        target.classList.add("active");
    }

    document.querySelectorAll(".nav-btn").forEach(btn=>{
        btn.classList.toggle(
            "active",
            btn.dataset.page === page
        );
    });

    $("#pageTitle").textContent = PAGE_TITLES[page] || "LexiMaster";

    $("#sidebar").classList.remove("open");

    if(page === "dashboard"){
        renderDashboard();
    }

    if(page === "library"){
        renderLibrary();
    }

    if(page === "study"){
        startStudySession();
    }
}

document.querySelectorAll(".nav-btn").forEach(btn=>{
    btn.addEventListener("click",()=>{
        showPage(btn.dataset.page);
    });
});

$("#mobileMenu").addEventListener("click",()=>{
    $("#sidebar").classList.toggle("open");
});

$("#startStudy").addEventListener("click",()=>{
    showPage("study");
});

$("#quickAdd").addEventListener("click",()=>{
    openAddModal();
});

$("#dashboardAdd").addEventListener("click",()=>{
    openAddModal();
});

$("#libraryAdd").addEventListener("click",()=>{
    openAddModal();
});
function normalizeWord(word){
    return {
        id:word.id || uid(),
        word:word.word,
        pos:word.pos,
        meaning1:word.meaning1,
        meaning2:word.meaning2,
        example:word.example,
        exampleAr:word.exampleAr,
        createdAt:word.createdAt || Date.now()
    };
}

async function getDatabase(){
    const raw = localStorage.getItem(STORAGE_KEY);

    if(!raw){
        try{
            const response = await fetch('./data.json');
            if(!response.ok){
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const fetched = await response.json();
            INITIAL_WORDS = fetched;
            const initial = fetched.map(normalizeWord);
            localStorage.setItem(STORAGE_KEY,JSON.stringify(initial));
            return initial;
        }catch(error){
            console.error("Failed to fetch data.json:", error);
            const initial = INITIAL_WORDS.map(normalizeWord);
            localStorage.setItem(STORAGE_KEY,JSON.stringify(initial));
            return initial;
        }
    }

    try{
        const data = JSON.parse(raw);

        if(!Array.isArray(data) || data.length === 0){
            throw new Error("Invalid database");
        }

        return data.map(normalizeWord);

    }catch(error){
        try{
            const response = await fetch('./data.json');
            if(!response.ok){
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const fetched = await response.json();
            INITIAL_WORDS = fetched;
            const initial = fetched.map(normalizeWord);
            localStorage.setItem(STORAGE_KEY,JSON.stringify(initial));
            return initial;
        }catch(fetchError){
            console.error("Failed to fetch data.json:", fetchError);
            const initial = INITIAL_WORDS.map(normalizeWord);
            localStorage.setItem(STORAGE_KEY,JSON.stringify(initial));
            return initial;
        }
    }
}

function saveDatabase(){
    localStorage.setItem(STORAGE_KEY,JSON.stringify(database));
}

function getProgress(){
    const raw = localStorage.getItem(PROGRESS_KEY);

    if(!raw){
        return {};
    }

    try{
        return JSON.parse(raw) || {};
    }catch{
        return {};
    }
}

function saveProgress(){
    localStorage.setItem(PROGRESS_KEY,JSON.stringify(progress));
}

let database = [];
let progress = {};