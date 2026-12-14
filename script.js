// ================================================================
// script.js — সততা প্রি-ক্যাডেট স্কুল ফলাফল পোর্টাল (নতুন মার্কশিট ডিজাইন)
// সব তথ্য Google Sheet + config.js থেকে আসে
// ================================================================

let allRows = [];
let currentRow = null;
let studentMeritData = {}; // "class" -> { roll: { rank, avgGPA, merit } }

const $ = id => document.getElementById(id);
const classSelect = $("classSelect"), rollInput = $("rollInput"), searchBtn = $("searchBtn"),
      statusMsg = $("statusMsg"), printBtn = $("printBtn"), downloadBtn = $("downloadBtn"),
      downloadStatus = $("downloadStatus"), reportContainer = $("reportContainer"),
      viewRoutineBtn = $("viewRoutineBtn"), routineBackBtn = $("routineBackBtn"),
      routinePrintBtn = $("routinePrintBtn"), routineContainer = $("routineContainer"),
      adminBackBtn = $("adminBackBtn"), adminLogin = $("adminLogin"), adminControls = $("adminControls"),
      adminPassword = $("adminPassword"), adminLoginBtn = $("adminLoginBtn"), adminLoginMsg = $("adminLoginMsg"),
      adminClassSelect = $("adminClassSelect"), adminPrintBtn = $("adminPrintBtn"),
      adminStatusMsg = $("adminStatusMsg"), adminPrintArea = $("adminPrintArea");

const BN_DIGITS = ["০","১","২","৩","৪","৫","৬","৭","৮","৯"];
const BN_MONTHS = ["জানুয়ারি","ফেব্রুয়ারি","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগস্ট","সেপ্টেম্বর","অক্টোবর","নভেম্বর","ডিসেম্বর"];
const FONT_CLASS_MAP = { "tiro-bangla":"tiro-bangla-font", "hind-siliguri":"hind-siliguri-font", "baloo-da-2":"baloo-da-2-font" };

function getCfg(){
  return {
    useBn:   typeof USE_BENGALI_NUMBERS !== "undefined" ? USE_BENGALI_NUMBERS : true,
    numFont: typeof BENGALI_NUMBER_FONT !== "undefined" ? BENGALI_NUMBER_FONT : "tiro-bangla",
    scale:   typeof GRADE_SCALE !== "undefined" ? GRADE_SCALE : [
      { grade:"A+", min:80, max:100, point:5.00 },
      { grade:"A",  min:60, max:79,  point:4.00 },
      { grade:"B",  min:40, max:59,  point:3.00 },
      { grade:"C",  min:33, max:39,  point:2.00 },
      { grade:"F",  min:0,  max:32,  point:0.00 }
    ],
    pubDate: typeof RESULT_PUBLISH_DATE !== "undefined" ? RESULT_PUBLISH_DATE : ""
  };
}

function toBnDigits(str){
  const c = getCfg();
  const fontClass = FONT_CLASS_MAP[c.numFont] || "tiro-bangla-font";
  const out = c.useBn ? String(str).replace(/[0-9]/g, d => BN_DIGITS[d]) : str;
  return `<span class="bn-number ${fontClass}">${out}</span>`;
}

// NFC: বাংলা "য়" দুইভাবে টাইপ হতে পারে — দুটোকেই এক করে মেলানোর জন্য
function norm(key){ return String(key || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase(); }

function isNoGradeClass(cls){
  const list = typeof NO_GRADE_CLASSES !== "undefined" ? NO_GRADE_CLASSES : [];
  return list.some(c => norm(c) === norm(cls));
}

function generateMeritLabel(rank){
  if(!rank) return null;
  const l = rank % 10, l2 = rank % 100;
  if(l2 >= 11 && l2 <= 13) return rank + "th Merit";
  return rank + (l === 1 ? "st" : l === 2 ? "nd" : l === 3 ? "rd" : "th") + " Merit";
}

// গ্রেড হিসাব — GRADE_SCALE অনুযায়ী (মার্কশিটের গ্রেড টেবিলও একই স্কেল থেকে তৈরি হয়)
function gradeFromPercent(pct){
  for(const s of getCfg().scale){
    if(pct >= s.min) return { grade: s.grade, point: s.point };
  }
  return { grade: "F", point: 0 };
}
function gradeFromGPA(gpa){
  for(const s of getCfg().scale){
    if(gpa >= s.point) return s.grade;
  }
  return "F";
}

function issueTimestamp(){
  const n = new Date();
  const d = `${toBnDigits(n.getDate())}-${toBnDigits(String(n.getMonth()+1).padStart(2,"0"))}-${toBnDigits(n.getFullYear())}`;
  const h = n.getHours() % 12 || 12;
  const t = `${toBnDigits(String(h).padStart(2,"0"))}:${toBnDigits(String(n.getMinutes()).padStart(2,"0"))}`;
  return `ইস্যুর তারিখ: ${d} সময়: ${t}`;
}

function publishDate(){
  const p = getCfg().pubDate;
  if(p) return p;
  const n = new Date();
  return `${toBnDigits(n.getDate())} ${BN_MONTHS[n.getMonth()]} ${toBnDigits(n.getFullYear())}`;
}

// মার্কশিট সিরিয়াল: ক্লাসের কোড + রোল (যেমন C52026120 + 11 = C5202612011)
// ক্লাসের নাম থেকে কোড: "ফাইভ"/"Five"/"Class 5"/"৫ম" → 5, "Cadet Two" → 2, "প্লে" → P, "নার্সারী" → N
const CLASS_WORD_CODES = [
  ["nursery","N"],["নার্সারী","N"],["নার্সারি","N"],["play","P"],["প্লে","P"],["kg","K"],["কেজি","K"],
  ["seven","7"],["সেভেন","7"],["সপ্তম","7"],["eight","8"],["এইট","8"],["অষ্টম","8"],
  ["one","1"],["ওয়ান","1"],["প্রথম","1"],["two","2"],["টু","2"],["দ্বিতীয়","2"],
  ["three","3"],["থ্রি","3"],["তৃতীয়","3"],["four","4"],["ফোর","4"],["চতুর্থ","4"],
  ["five","5"],["ফাইভ","5"],["পঞ্চম","5"],["six","6"],["সিক্স","6"],["ষষ্ঠ","6"]
];
function classCode(cls){
  const n = norm(cls).replace(/[০-৯]/g, c => BN_DIGITS.indexOf(c));
  const d = n.match(/\d+/);
  if(d) return String(parseInt(d[0], 10));
  const hit = CLASS_WORD_CODES.find(([w]) => n.includes(norm(w)));
  return hit ? hit[1] : n.replace(/[^a-z\u0980-\u09ff]/g, "").slice(0, 2).toUpperCase();
}

// মার্কশিট সিরিয়াল = C + ক্লাস কোড + সাল + পরীক্ষার কোড + রোল (যেমন C5 2026 120 11 → C5202612011)
// config.js-এর SERIAL_CODES-এ কোনো ক্লাসের কোড নিজে দিলে সেটাই ব্যবহার হবে
function getSerialNo(row){
  if(!row["class"] || !row["roll"]) return "";
  const pad = typeof SERIAL_ROLL_DIGITS !== "undefined" ? SERIAL_ROLL_DIGITS : 0;
  const roll = String(row["roll"]).trim().padStart(pad, "0");
  const custom = typeof SERIAL_CODES !== "undefined" ? SERIAL_CODES : {};
  const key = Object.keys(custom).find(k => norm(k) === norm(row["class"]));
  if(key) return custom[key] + roll;
  const year = typeof SERIAL_YEAR !== "undefined" ? SERIAL_YEAR : new Date().getFullYear();
  const exam = typeof SERIAL_EXAM_CODE !== "undefined" ? SERIAL_EXAM_CODE : "";
  return "C" + classCode(row["class"]) + year + exam + roll;
}

// স্বাক্ষর: শ্রেণি শিক্ষকের স্বাক্ষর ক্লাস অনুযায়ী (নাম বা ক্লাস কোড মিললেই হবে, যেমন "ফোর" = "Four" = "Class 4")
function getTeacherSign(row){
  if(typeof TEACHER_SIGNS === "undefined") return "";
  const key = Object.keys(TEACHER_SIGNS).find(k =>
    norm(k) === norm(row["class"]) || classCode(k) === classCode(row["class"]));
  return key ? TEACHER_SIGNS[key] : "";
}
function signImg(src, extraClass){
  return src ? `<img class="ms-sign-img ${extraClass || ""}" src="${src}" alt="" onerror="this.style.display='none'">` : "";
}
// config.js থেকে স্বাক্ষর ও QR-এর সাইজ (না থাকলে ডিফল্ট)
function sizeCfg(){
  const num = (v, d) => { const n = parseFloat(v); return isNaN(n) || n <= 0 ? d : n; };
  return {
    teacher:   num(typeof TEACHER_SIGN_HEIGHT   !== "undefined" ? TEACHER_SIGN_HEIGHT   : null, 34),
    principal: num(typeof PRINCIPAL_SIGN_HEIGHT !== "undefined" ? PRINCIPAL_SIGN_HEIGHT : null, 34),
    qr:        num(typeof QR_CODE_SIZE          !== "undefined" ? QR_CODE_SIZE          : null, 58)
  };
}

// QR-এর লিংক: সিরিয়াল থাকলে ?verify=সিরিয়াল, না থাকলে ?class=..&roll=..
function getVerifyUrl(row){
  const base = (typeof SITE_URL !== "undefined" && SITE_URL) ? SITE_URL.replace(/\/+$/, "") : location.origin;
  const serial = getSerialNo(row);
  return serial
    ? `${base}/portal.html?verify=${encodeURIComponent(serial)}`
    : `${base}/portal.html?class=${encodeURIComponent(row["class"] || "")}&roll=${encodeURIComponent(row["roll"] || "")}`;
}

function getSubjectKeys(){ return Object.keys(SUBJECT_LABELS); }

// একটি বিষয়ের সব তথ্য — Sheet-এ total/%/grade/gpa/result থাকলে সেটাই, না থাকলে নিজে হিসাব
function getSubjectMarks(row, key){
  const S = {
    mt2:    typeof MT2_COLUMN_SUFFIX     !== "undefined" ? MT2_COLUMN_SUFFIX     : " mt2",
    max:    typeof MAX_COLUMN_SUFFIX     !== "undefined" ? MAX_COLUMN_SUFFIX     : " max",
    total:  typeof TOTAL_COLUMN_SUFFIX   !== "undefined" ? TOTAL_COLUMN_SUFFIX   : " total",
    pct:    typeof PERCENT_COLUMN_SUFFIX !== "undefined" ? PERCENT_COLUMN_SUFFIX : " %",
    grade:  typeof GRADE_COLUMN_SUFFIX   !== "undefined" ? GRADE_COLUMN_SUFFIX   : " grade",
    result: typeof RESULT_COLUMN_SUFFIX  !== "undefined" ? RESULT_COLUMN_SUFFIX  : " result",
    point:  typeof POINT_COLUMN_SUFFIX   !== "undefined" ? POINT_COLUMN_SUFFIX   : " gpa"
  };
  const defMax = typeof DEFAULT_MAX_MARKS !== "undefined" ? DEFAULT_MAX_MARKS : 100;

  const obtained = parseFloat(row[key]);
  const mt2 = parseFloat(row[key + S.mt2]);
  const maxS = parseFloat(row[key + S.max]);
  const hasAny = !isNaN(obtained) || !isNaN(mt2);
  const max = isNaN(maxS) ? defMax : maxS;
  const ob = isNaN(obtained) ? 0 : obtained;
  const m2 = isNaN(mt2) ? 0 : mt2;

  const totS = parseFloat(row[key + S.total]);
  const total = isNaN(totS) ? ob + m2 : totS;
  const pctS = parseFloat(row[key + S.pct]);
  const pct = isNaN(pctS) ? (max ? total / max * 100 : 0) : pctS;
  const gS = (row[key + S.grade] || "").trim();
  const grade = gS || gradeFromPercent(pct).grade;
  const pS = parseFloat(row[key + S.point]);
  const point = isNaN(pS) ? gradeFromPercent(pct).point : pS;
  const rS = (row[key + S.result] || "").trim().toLowerCase();
  const result = rS ? ((rS === "fail" || rS === "ফেল") ? "FAIL" : "PASS") : (pct >= 33 ? "PASS" : "FAIL");

  return { obtained: ob, mt2: m2, hasMt2: !isNaN(mt2), max, total, pct, grade, point, result, hasAny };
}

function getCombinedAttendance(row){
  if(typeof ATTENDANCE_ADD_TO_TOTAL === "undefined" || !ATTENDANCE_ADD_TO_TOTAL) return null;
  const v = parseFloat(row["attendance"]);
  if(isNaN(v)) return null;
  return { obtained: v, max: typeof ATTENDANCE_MAX_MARKS !== "undefined" ? ATTENDANCE_MAX_MARKS : 10 };
}

// একজন শিক্ষার্থীর সব লাইন (বিষয় + উপস্থিতি) এবং মোট হিসাব — মার্কশিট ও মেরিট দুটোতেই একই হিসাব
function computeStudent(row){
  const items = [];
  let totalObtained = 0, totalMax = 0, totalPoints = 0, count = 0, failCount = 0;

  getSubjectKeys().forEach(key => {
    const m = getSubjectMarks(row, key);
    if(!m.hasAny) return;
    if(m.result === "FAIL") failCount++;
    totalObtained += m.total; totalMax += m.max; totalPoints += m.point; count++;
    items.push({ label: SUBJECT_LABELS[key] || key, mt2: m.hasMt2 ? m.mt2 : null, sem: m.obtained,
                 total: m.total, point: m.point, grade: m.grade, result: m.result });
  });

  // উপস্থিতি: নম্বর টোটালে ও পয়েন্ট GPA-তে যোগ হবে, কিন্তু ফেল করলেও পুরো রেজাল্ট FAILED হবে না
  const att = getCombinedAttendance(row);
  if(att){
    const pct = att.obtained / att.max * 100;
    const g = gradeFromPercent(pct);
    totalObtained += att.obtained; totalMax += att.max; totalPoints += g.point; count++;
    items.push({ label: typeof ATTENDANCE_LABEL !== "undefined" ? ATTENDANCE_LABEL : "উপস্থিতি",
                 mt2: null, sem: att.obtained, total: att.obtained, point: g.point, grade: g.grade,
                 result: pct >= 33 ? "PASS" : "FAIL" });
  }

  return { items, totalObtained, totalMax, failCount, avgGPA: count ? totalPoints / count : 0 };
}

// ============ মেরিট ============
// নিয়ম: পাস করা আগে > Total বেশি > GPA বেশি > সব সমান হলে একই Rank
function calculateMeritForAllClasses(){
  studentMeritData = {};
  if(typeof ENABLE_MERIT_SYSTEM === "undefined" || !ENABLE_MERIT_SYSTEM) return;
  const limit = typeof MERIT_POSITION_LIMIT !== "undefined" ? MERIT_POSITION_LIMIT : 99999;
  const classes = [...new Set(allRows.map(r => r["class"]).filter(Boolean))];

  classes.forEach(cls => {
    const list = allRows.filter(r => norm(r["class"]) === norm(cls))
      .map(row => ({ row, ...computeStudent(row) }));

    list.sort((a, b) => {
      if((a.failCount > 0) !== (b.failCount > 0)) return a.failCount > 0 ? 1 : -1;
      if(b.totalObtained !== a.totalObtained) return b.totalObtained - a.totalObtained;
      return b.avgGPA - a.avgGPA;
    });

    const map = studentMeritData[norm(cls)] = {};
    let lastRank = 0;
    list.forEach((it, i) => {
      const p = list[i - 1];
      const same = p && (p.failCount > 0) === (it.failCount > 0) &&
                   p.totalObtained === it.totalObtained && p.avgGPA === it.avgGPA;
      const rank = same ? lastRank : i + 1;
      lastRank = rank;
      map[it.row["roll"]] = { rank, avgGPA: it.avgGPA, merit: rank <= limit ? generateMeritLabel(rank) : null };
    });
  });
}

// অগ্রাধিকার: ফেল > আগের পরীক্ষার তুলনায় র‍্যাঙ্ক পরিবর্তন > REMARKS_BY_RANK
function getRemarksForStudent(rank, anyFail, prevRank){
  if(anyFail) return REMARKS_BY_RANK["fail"] || "আরও পরিশ্রম করে পরবর্তী পরীক্ষায় ভালো ফলাফল করতে হবে।";
  if(rank && prevRank && typeof REMARKS_BY_CHANGE !== "undefined"){
    if(rank < prevRank) return REMARKS_BY_CHANGE.improved;
    if(rank > prevRank) return REMARKS_BY_CHANGE.dropped;
    return REMARKS_BY_CHANGE.same;
  }
  if(rank && REMARKS_BY_RANK[String(rank)]) return REMARKS_BY_RANK[String(rank)];
  return REMARKS_BY_RANK["pass"] || "নিয়মিত ক্লাসে উপস্থিত থাকবে। আরও ভালো করার চেষ্টা করবে।";
}

// ============ মার্কশিট (নতুন ডিজাইন) ============
function buildReportCardHTML(row){
  const noGrade = isNoGradeClass(row["class"]);
  const s = computeStudent(row);
  const passed = s.failCount === 0;

  const meritInfo = studentMeritData[norm(row["class"])] ? studentMeritData[norm(row["class"])][row["roll"]] : null;
  const rank = meritInfo ? meritInfo.rank : null;
  const meritText = meritInfo && meritInfo.merit ? meritInfo.merit.replace(/\s*Merit$/i, "") : "-";
  const showExcellent = typeof EXCELLENT_BADGE_CLASSES !== "undefined" &&
    EXCELLENT_BADGE_CLASSES.some(c => norm(c) === norm(row["class"])) &&
    rank && rank <= (typeof EXCELLENT_BADGE_LIMIT !== "undefined" ? EXCELLENT_BADGE_LIMIT : 3);

  let remarks = row["remarks"];
  if(!remarks){
    const p = parseInt(row["previous rank"], 10);
    remarks = getRemarksForStudent(rank, !passed, isNaN(p) ? null : p);
  }
  const serial = getSerialNo(row);
  const father = row["father's name"] || row["fathers name"] || row["father name"] || row["father"] || "";
  const resultTag = `<span class="ms-res ${passed ? "" : "ms-fail"}">${passed ? "PASSED" : "FAILED"}</span>`;
  const gpaCell = noGrade ? resultTag
    : `${toBnDigits(s.avgGPA.toFixed(2))}<span>${gradeFromGPA(s.avgGPA)}</span>${resultTag}`;

  const subjectRows = s.items.map((it, i) => `
    <tr>
      <td class="ms-sub">${it.label}</td>
      <td>${it.mt2 === null ? "" : toBnDigits(it.mt2)}</td>
      <td>${toBnDigits(it.sem)}</td>
      <td class="ms-obt">${toBnDigits(it.total)}</td>
      <td>${noGrade ? "-" : toBnDigits(it.point.toFixed(2))}</td>
      <td class="${it.result === "FAIL" ? "ms-fail" : ""}">${noGrade ? it.result : it.grade}</td>
      ${i === 0 ? `<td rowspan="${s.items.length}" class="ms-gpa">${gpaCell}</td>` : ""}
    </tr>`).join("");

  const gradeRows = getCfg().scale.map(g =>
    `<tr><td>${g.grade}</td><td>${g.min}-${g.max}</td><td>${Number(g.point).toFixed(2)}</td></tr>`).join("");

  return `
  <div class="report-outer" style="--sign-t:${sizeCfg().teacher}px;--sign-p:${sizeCfg().principal}px;--qr:${sizeCfg().qr}px;">
    <div class="report-inner">
      <div class="ms-header">
        <img class="ms-logo" src="${typeof SCHOOL_LOGO !== "undefined" ? SCHOOL_LOGO : "logo.png"}" alt="" onerror="this.style.display='none'">
        <h2 class="ms-school">${SCHOOL_INFO.name}</h2>
        ${serial ? `<div class="ms-serial">মার্কশিট নং<b>${serial}</b></div>` : ""}
        <p class="ms-addr">${SCHOOL_INFO.address} &nbsp;|&nbsp; স্থাপিতঃ ${toBnDigits(SCHOOL_INFO.established)}ইং</p>
        <p class="ms-addr">${[SCHOOL_INFO.phone ? "যোগাযোগঃ " + SCHOOL_INFO.phone : "", String(SCHOOL_INFO.email || "").trim()].filter(Boolean).join(" &nbsp;|&nbsp; ")}</p>
        <p class="ms-cls">${row["class"] || ""}</p>
        <p class="ms-exam">মার্কশিট: ${SCHOOL_INFO.examLabel}</p>
      </div>

      <div class="ms-top">
        <table class="ms-info">
          <tr><td colspan="2" class="ms-pub">প্রকাশের তারিখ: ${publishDate()}</td></tr>
          <tr><td colspan="2" class="ms-ttl">শিক্ষার্থীর তথ্য</td></tr>
          <tr><td>রোল</td><td>${toBnDigits(row["roll"] || "-")}</td></tr>
          <tr><td>নাম</td><td>${row["name"] || "-"}</td></tr>
          ${father ? `<tr><td>পিতার নাম</td><td>${father}</td></tr>` : ""}
          <tr><td>মোট পূর্ণমান</td><td>${toBnDigits(s.totalMax)}</td></tr>
          <tr><td>মোট প্রাপ্ত নম্বর</td><td>${toBnDigits(s.totalObtained)}</td></tr>
          <tr><td>মেধাস্থান</td><td>${meritText}${showExcellent ? ' <span class="ms-badge">🌟 Excellent</span>' : ""}</td></tr>
        </table>
        ${noGrade ? "" : `<table class="ms-grade"><tr><th>গ্রেড</th><th>নম্বর</th><th>পয়েন্ট</th></tr>${gradeRows}</table>`}
      </div>

      <table class="ms-marks">
        <tr>
          <th>বিষয়ের নাম</th><th>MT2</th><th>সেমিস্টার</th><th>প্রাপ্ত<br>নম্বর</th>
          <th>গ্রেড<br>পয়েন্ট</th><th>লেটার<br>গ্রেড</th><th>গ্রেড পয়েন্ট গড়<br>(জিপিএ)</th>
        </tr>
        ${subjectRows}
      </table>

      <div class="ms-remarks"><b>মন্তব্য:</b> ${remarks}</div>

      <div class="ms-sign">
        <div>${signImg(getTeacherSign(row), "ms-sign-teacher")}<span class="ms-sign-line">শ্রেণি শিক্ষক</span></div>
        <div><span class="ms-sign-line">অভিভাবক</span></div>
        <div>${signImg(typeof PRINCIPAL_SIGN !== "undefined" ? PRINCIPAL_SIGN : "", "ms-sign-principal")}<span class="ms-sign-line">অধ্যক্ষ</span></div>
      </div>

      <div class="ms-footer">
        <span class="ms-qr">
          <img src="https://api.qrserver.com/v1/create-qr-code/?size=${Math.max(180, Math.round(sizeCfg().qr * 3))}x${Math.max(180, Math.round(sizeCfg().qr * 3))}&margin=0&data=${encodeURIComponent(getVerifyUrl(row))}" alt="QR">
          <span>মার্কশিট যাচাই করতে QR কোড স্ক্যান করুন<br><small>${(typeof SITE_URL !== "undefined" && SITE_URL) || location.origin}</small></span>
        </span>
        <span>${issueTimestamp()}</span>
      </div>
    </div>
  </div>`;
}


// ============ এক পেইজে ফিট ============
// প্রতিটা মার্কশিটের আসল উচ্চতা A4 লেআউটে মেপে দেখে; এক পেইজের চেয়ে বড় হলে
// প্রিন্টে কতটা ছোট করতে হবে (--fit) সেটা বসিয়ে দেয়। ফলে কখনো ২ পেইজ হবে না।
const A4_CONTENT_PX = 276 * 96 / 25.4; // প্রিন্টে মার্কশিটের উচ্চতা (276mm)
function fitReportsToA4(root){
  (root || document).querySelectorAll(".report-outer").forEach(outer => {
    const inner = outer.querySelector(".report-inner");
    if(!inner) return;
    outer.classList.add("a4-mode");
    const prevMin = inner.style.minHeight;
    inner.style.minHeight = "0";
    const natural = inner.scrollHeight;
    inner.style.minHeight = prevMin;
    outer.classList.remove("a4-mode");
    const fit = natural > A4_CONTENT_PX ? Math.max(0.5, (A4_CONTENT_PX / natural) * 0.98) : 1;
    outer.style.setProperty("--fit", fit.toFixed(4));
  });
}
function refitAll(){ fitReportsToA4(reportContainer); fitReportsToA4(adminPrintArea); }
if(document.fonts && document.fonts.ready) document.fonts.ready.then(refitAll);
window.addEventListener("beforeprint", refitAll);

// ============ ডেটা লোড (একাধিক শীট) ============
function parseOneSheet(url){
  return new Promise(resolve => {
    let done = false;
    const finish = rows => { if(done) return; done = true; clearTimeout(timer); resolve(rows); };
    const timer = setTimeout(() => finish([]), 25000); // নেট স্লো হলে ২৫ সেকেন্ড পর থেমে যাবে
    Papa.parse(url, {
      download: true, header: true, skipEmptyLines: true,
      complete: res => finish(res.data.map(r => {
        const c = {};
        Object.keys(r).forEach(k => c[norm(k)] = String(r[k] || "").trim());
        return c;
      })),
      error: () => finish([])
    });
  });
}

const DATA_CACHE_KEY = "reportCardDataCache_v1";
async function loadData(){
  const urls = (SHEET_CSV_URLS || []).filter(u => u && !u.includes("PASTE_"));
  if(!urls.length){ classSelect.innerHTML = `<option value="">⚠️ config.js এ শীট লিংক বসান</option>`; return; }

  // আগের লোড করা ডেটা থাকলে সাথে সাথে দেখানো হয়, পেছনে নতুন ডেটা এসে চুপচাপ আপডেট করে দেয়
  let hasCache = false;
  try{
    const cached = JSON.parse(localStorage.getItem(DATA_CACHE_KEY) || "null");
    if(Array.isArray(cached) && cached.length){
      allRows = cached;
      calculateMeritForAllClasses();
      populateClasses(classSelect);
      populateClasses(adminClassSelect, true);
      hasCache = true;
    }
  }catch(e){}
  if(!hasCache) classSelect.innerHTML = `<option value="">লোড হচ্ছে...</option>`;

  const fresh = (await Promise.all(urls.map(parseOneSheet))).flat();
  if(!fresh.length){
    if(!hasCache) classSelect.innerHTML = `<option value="">⚠️ লোড ব্যর্থ হয়েছে, নিচে ক্লিক করুন</option><option value="__retry__">🔄 আবার চেষ্টা করুন</option>`;
    else setTimeout(handleVerifyLink, 0);
    return; // পুরনো ডেটা না মুছে যা দেখানো হয়েছে সেটাই থাকবে
  }
  allRows = fresh;
  try{ localStorage.setItem(DATA_CACHE_KEY, JSON.stringify(fresh)); }catch(e){}
  calculateMeritForAllClasses();
  populateClasses(classSelect);
  populateClasses(adminClassSelect, true);
  setTimeout(handleVerifyLink, 0); // QR স্ক্যান করে আসলে সরাসরি মার্কশিট দেখাবে (সবসময় নতুন ডেটা থেকে)
}

function populateClasses(sel, withAll){
  const prev = sel.value;
  const classes = [...new Set(allRows.map(r => r["class"]).filter(Boolean))];
  if(!classes.length){ sel.innerHTML = `<option value="">কোনো ক্লাস পাওয়া যায়নি</option>`; return; }
  sel.innerHTML = (withAll ? `<option value="__all__">সব ক্লাস</option>` : "") +
    classes.map(c => `<option value="${c}">${c}</option>`).join("");
  if(prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
}

// ============ সার্চ ============
// ============ ফলাফল প্রকাশ নিয়ন্ত্রণ ============
// config.js-এ RESULT_PUBLISHED = false থাকলে সাধারণ মানুষ রেজাল্ট দেখতে পারবে না,
// শুধু এডমিন লগইন করে দেখতে/প্রিন্ট করতে পারবে। true করলেই সবাই দেখতে পারবে।
function isAdminSession(){
  try{ return sessionStorage.getItem("sotota_admin") === "1"; }catch(e){ return false; }
}
function resultsOpen(){
  const published = typeof RESULT_PUBLISHED === "undefined" ? true : RESULT_PUBLISHED;
  return published || isAdminSession();
}
function notPublishedMsg(){
  return typeof RESULT_NOT_PUBLISHED_MSG !== "undefined" && RESULT_NOT_PUBLISHED_MSG
    ? RESULT_NOT_PUBLISHED_MSG : "⏳ ফলাফল এখনো প্রকাশিত হয়নি। প্রকাশের পর এখানে দেখতে পারবেন।";
}
function showPublishState(){
  const published = typeof RESULT_PUBLISHED === "undefined" ? true : RESULT_PUBLISHED;
  const note = $("publishNote");
  if(!note) return;
  if(published){ note.classList.add("hidden"); return; }
  note.textContent = isAdminSession()
    ? "🔒 এডমিন প্রিভিউ: ফলাফল এখনো সবার জন্য খোলা হয়নি — শুধু আপনি দেখতে পারছেন।"
    : notPublishedMsg();
  note.className = "publish-note " + (isAdminSession() ? "admin" : "");
}

function searchResult(){
  const cls = classSelect.value, roll = rollInput.value.trim();
  statusMsg.textContent = "";
  if(!resultsOpen()){ statusMsg.textContent = notPublishedMsg(); return; }
  if(!cls){ statusMsg.textContent = "অনুগ্রহ করে শ্রেণী নির্বাচন করুন"; return; }
  if(!roll){ statusMsg.textContent = "অনুগ্রহ করে রোল নম্বর দিন"; return; }
  const match = allRows.find(r => norm(r["class"]) === norm(cls) && r["roll"] === roll);
  if(!match){ statusMsg.textContent = "এই রোল নম্বরের কোনো ফলাফল পাওয়া যায়নি"; return; }
  currentRow = match;
  reportContainer.innerHTML = buildReportCardHTML(match);
  goToPage("resultPage");
  fitReportsToA4(reportContainer);
}

function goToPage(id){
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  $(id).classList.add("active");
  window.scrollTo(0, 0);
}

// ============ রুটিন ============
function buildRoutineHTML(){
  if(typeof ROUTINE_INFO === "undefined") return `<p class="status-msg">রুটিন এখনো যোগ করা হয়নি।</p>`;
  const head = `<th>শ্রেণি</th><th>সময়</th>` + ROUTINE_INFO.dates.map(d => `<th>${d.date}<br>${d.day}</th>`).join("");
  const body = ROUTINE_INFO.classes.map(c =>
    `<tr><td class="subj-name">${c.name}</td><td>${c.time}</td>${c.subjects.map(s => `<td>${s || "-"}</td>`).join("")}</tr>`).join("");
  return `
    <div class="routine-header"><h2>${SCHOOL_INFO.name}</h2><p class="routine-title">${ROUTINE_INFO.title}</p></div>
    <div class="table-scroll"><table class="routine-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="routine-rules"><h3>নিয়মাবলীঃ</h3><ol>${ROUTINE_INFO.rules.map(r => `<li>${r}</li>`).join("")}</ol></div>`;
}

// ============ এডমিন ============
function adminLoginCheck(){
  if(adminPassword.value.trim() === ADMIN_PASSWORD){
    adminLogin.classList.add("hidden");
    adminControls.classList.remove("hidden");
    adminLoginMsg.textContent = "";
    try{ sessionStorage.setItem("sotota_admin", "1"); }catch(e){}
    showPublishState();
  } else adminLoginMsg.textContent = "ভুল পাসওয়ার্ড";
}

function adminPrintAll(){
  const cls = adminClassSelect.value;
  if(!cls){ adminStatusMsg.textContent = "অনুগ্রহ করে শ্রেণী নির্বাচন করুন"; return; }
  const rows = cls === "__all__" ? allRows : allRows.filter(r => norm(r["class"]) === norm(cls));
  if(!rows.length){ adminStatusMsg.textContent = "এই ক্লাসে কোনো শিক্ষার্থী পাওয়া যায়নি"; adminPrintArea.innerHTML = ""; return; }
  adminStatusMsg.innerHTML = `${toBnDigits(rows.length)} টি মার্কশিট তৈরি হয়েছে — প্রিন্ট ডায়ালগ খুলছে...`;
  adminPrintArea.innerHTML = rows.map(r => `<div class="print-page">${buildReportCardHTML(r)}</div>`).join("");
  const mode = document.querySelector('input[name="adminPrintMode"]:checked');
  adminPrintArea.classList.toggle("grayscale-print", !!mode && mode.value === "bw");
  fitReportsToA4(adminPrintArea);
  setTimeout(() => window.print(), 300);
}

// ============ PDF ডাউনলোড ============
async function downloadCurrentReportPDF(){
  if(!currentRow) return;
  downloadBtn.disabled = true;
  downloadStatus.style.color = "var(--muted)";
  downloadStatus.textContent = "PDF তৈরি হচ্ছে, একটু অপেক্ষা করুন...";
  try{
    const target = reportContainer.querySelector(".report-outer");
    window.scrollTo(0, 0);
    if(document.fonts && document.fonts.ready) await document.fonts.ready;
    await Promise.all([...target.querySelectorAll("img")].map(img => img.complete ? null :
      new Promise(r => { img.addEventListener("load", r, {once:true}); img.addEventListener("error", r, {once:true}); })));

    // PDF সবসময় A4 ডেস্কটপ লেআউটে হবে (মোবাইলেও) — ক্যাপচারের সময় সাময়িকভাবে ৭৯৪px চওড়া
    target.classList.add("a4-mode");
    const canvas = await html2canvas(target, { scale: 2, backgroundColor: "#ffffff", useCORS: true,
      allowTaint: true, logging: false, scrollX: 0, scrollY: 0, windowWidth: 900 });
    target.classList.remove("a4-mode");

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
    let w = pw, h = pw * canvas.height / canvas.width;
    if(h > ph){ h = ph; w = ph * canvas.width / canvas.height; } // এক পেইজে ফিট
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", (pw - w) / 2, (ph - h) / 2, w, h);

    const name = (currentRow["name"] || "student").replace(/[^\w\u0980-\u09FF]+/g, "_");
    pdf.save(`${name}_Roll-${currentRow["roll"] || ""}_Result.pdf`);
    downloadStatus.style.color = "#0a8a4a";
    downloadStatus.textContent = "✅ ডাউনলোড সম্পন্ন হয়েছে!";
  } catch(e){
    downloadStatus.style.color = "var(--red)";
    downloadStatus.textContent = "দুঃখিত, PDF তৈরি করা যায়নি। আবার চেষ্টা করুন।";
  } finally {
    const t = reportContainer.querySelector(".report-outer");
    if(t) t.classList.remove("a4-mode");
    downloadBtn.disabled = false;
  }
}

// ============ ইভেন্ট ============
classSelect.addEventListener("change", () => { if(classSelect.value === "__retry__") loadData(); });
searchBtn.addEventListener("click", searchResult);
rollInput.addEventListener("keydown", e => { if(e.key === "Enter") searchResult(); });
printBtn.addEventListener("click", () => window.print());
downloadBtn.addEventListener("click", downloadCurrentReportPDF);
$("backBtn").addEventListener("click", () => {
  $("verifyBanner").classList.add("hidden");
  history.replaceState(null, "", location.pathname);
  goToPage("searchPage");
});

// ============ QR যাচাই ============
// লিংকে ?verify=সিরিয়াল (বা ?class=..&roll=..) থাকলে শীট থেকে আসল মার্কশিট খুঁজে দেখায়
function handleVerifyLink(){
  const q = new URLSearchParams(location.search);
  const serial = (q.get("verify") || "").trim();
  const cls = (q.get("class") || "").trim(), roll = (q.get("roll") || "").trim();
  if(!serial && !(cls && roll)) return;
  if(!resultsOpen()){ statusMsg.textContent = notPublishedMsg(); goToPage("searchPage"); return; }

  const match = serial
    ? allRows.find(r => getSerialNo(r).toLowerCase() === serial.toLowerCase())
    : allRows.find(r => norm(r["class"]) === norm(cls) && r["roll"] === roll);
  const banner = $("verifyBanner");

  if(!match){
    statusMsg.textContent = `⚠️ ${serial ? "এই সিরিয়াল নম্বরের (" + serial + ")" : "এই শ্রেণী ও রোলের"} কোনো মার্কশিট পাওয়া যায়নি। মার্কশিটটি আসল কিনা স্কুলে যোগাযোগ করে নিশ্চিত হোন।`;
    goToPage("searchPage");
    return;
  }

  currentRow = match;
  reportContainer.innerHTML = buildReportCardHTML(match);
  banner.innerHTML = `✅ <b>যাচাই করা হয়েছে:</b> এটি স্কুলের ওয়েবসাইটে সংরক্ষিত আসল ফলাফল${serial ? " (মার্কশিট নং " + serial + ")" : ""}। আপনার হাতের মার্কশিটের নাম, নম্বর ও জিপিএ নিচের সাথে মিলিয়ে দেখুন — না মিললে মার্কশিটটি পরিবর্তিত বা জাল।`;
  banner.classList.remove("hidden");
  goToPage("resultPage");
  fitReportsToA4(reportContainer);
}
routinePrintBtn.addEventListener("click", () => window.print());
adminBackBtn.addEventListener("click", () => { history.replaceState(null, "", location.pathname); goToPage("searchPage"); });
adminLoginBtn.addEventListener("click", adminLoginCheck);
adminPassword.addEventListener("keydown", e => { if(e.key === "Enter") adminLoginCheck(); });
adminPrintBtn.addEventListener("click", adminPrintAll);
$("adminSearchBtn").addEventListener("click", () => {
  history.replaceState(null, "", location.pathname);
  goToPage("searchPage");
});
// আগে লগইন করা থাকলে (এই ট্যাবে) এডমিন প্যানেল সরাসরি খোলা থাকবে
if(isAdminSession()){ adminLogin.classList.add("hidden"); adminControls.classList.remove("hidden"); }
showPublishState();

// হ্যাশ অনুযায়ী পেইজ: portal.html#routine → রুটিন, portal.html#admin → এডমিন (গোপন, কোনো বাটন নেই)
function showRoutine(){ routineContainer.innerHTML = buildRoutineHTML(); goToPage("routinePage"); }
function currentHash(){ return (location.hash || "").trim().toLowerCase(); }
function checkSecretAdminEntry(){ if(currentHash() === "#admin") goToPage("adminPage"); }
function checkRoutineEntry(){ if(currentHash() === "#routine") showRoutine(); }
window.addEventListener("hashchange", () => { checkSecretAdminEntry(); checkRoutineEntry(); });
checkSecretAdminEntry();
checkRoutineEntry();

loadData();

// ============ অ্যাপ ইন্সটল (PWA) ============
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); deferredInstall = e; $("installBtn").classList.remove("hidden");
});
$("installBtn").addEventListener("click", async () => {
  if(!deferredInstall) return;
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  $("installBtn").classList.add("hidden");
});
window.addEventListener("appinstalled", () => $("installBtn").classList.add("hidden"));
// iPhone/iPad (Safari) এ ইন্সটল বাটন নেই — তাই নির্দেশনা দেখাবে (অ্যাপ হিসেবে খোলা থাকলে দেখাবে না)
const isStandalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if(/iphone|ipad|ipod/i.test(navigator.userAgent) && !isStandalone) $("iosHint").classList.remove("hidden");
if("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
