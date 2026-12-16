/* =========================================================
   Admin.gs - অ্যাডমিন প্যানেলের সার্ভার অংশ

   এই ফাইল যা করে:
   - অ্যাডমিন লগইন (আলাদা ইউজারনেম ও পাসওয়ার্ড)
   - পরিসংখ্যান (মোট রেজিস্ট্রেশন, শ্রেণি/লিঙ্গ/বিভাগ অনুযায়ী ইত্যাদি)
   - প্রতিযোগীদের তালিকা: খোঁজা, ফিল্টার, সাজানো, পাতা ভাগ
   - একজনের তথ্য দেখা, সম্পাদনা, মুছে ফেলা
   - প্রতিযোগীর পাসওয়ার্ড রিসেট, ওয়েলকাম মেইল আবার পাঠানো
   - রেজিস্ট্রেশন চালু/বন্ধ ও শেষ তারিখ ঠিক করা
   - অ্যাডমিনের কাজের লগ (AdminLog ট্যাবে জমা হয়)

   সেটআপ (একবারই):
   ১. Apps Script এ নতুন Script ফাইল খুলে নাম দিন Admin, এই পুরো কোড পেস্ট করুন
   ২. আরেকটা নতুন ফাইল AdminAccounts বানিয়ে সেই কোড পেস্ট করুন, তারপর সেখানকার
      নির্দেশ মেনে setupAdmin চালান (অ্যাডমিনদের তথ্য "Admins" ট্যাবে থাকে)
   ৩. Code.gs এ ছোট ২টা লাইন যোগ করুন (নিচে দেখুন), তারপর Deploy > New version

   Code.gs এ যোগ করার ২টা লাইন:
   (ক) doPost ফাংশনে, return reply(false,"অজানা অনুরোধ।"); লাইনের ঠিক আগে:
       if (a.indexOf("admin") === 0 && typeof adminHandle === "function") return adminHandle(d);
   (খ) register ফাংশনের একদম শুরুতে:
       if (typeof registrationClosedMessage === "function") { var closed = registrationClosedMessage(); if (closed) return reply(false, closed); }
   ========================================================= */

// অ্যাডমিনের ইউজারনেম/পাসওয়ার্ড এখন আলাদা ফাইল AdminAccounts.gs এ (শিটের "Admins" ট্যাবে জমা থাকে)

// ---------- সেটিংস ----------

var ADMIN_SESSION_HOURS = 8;      // একবার লগইন করলে কত ঘণ্টা থাকবে
var ADMIN_MAX_TRIES = 5;          // কতবার ভুল পাসওয়ার্ড দিলে আটকাবে
var ADMIN_LOCK_MIN = 15;          // আটকে থাকার সময় (মিনিট)
var ADMIN_CID = "__ADMIN__";      // অ্যাডমিনের লগইন টোকেনের পরিচয় (বদলাবেন না)
var ADMIN_REG_SHEET = "Registrations";
var ADMIN_LOG_SHEET = "AdminLog";

// শ্রেণি অনুযায়ী ক্যাটাগরি (registration.js এর সাথে একই)
var ADMIN_CLASS_CATEGORY = {
  "Class 3": "Primary", "Class 4": "Primary", "Class 5": "Primary",
  "Class 6": "Junior", "Class 7": "Junior", "Class 8": "Junior",
  "Class 9": "Secondary", "Class 10": "Secondary",
  "Class 11": "Higher Secondary", "Class 12": "Higher Secondary"
};

var ADMIN_CATEGORIES = ["Primary", "Junior", "Secondary", "Higher Secondary"];

// কোন অ্যাডমিন এই অনুরোধ করছে (কাজের লগে নাম লেখার জন্য)
var adminActor = "";

// =========================================================
// সব অ্যাডমিন অনুরোধ এখানে আসে (Code.gs থেকে পাঠানো হয়)
// =========================================================
function adminHandle(d) {
  var action = d.action;

  if (action === "adminLogin") {
    return adminLogin(d); // AdminAccounts.gs এ আছে
  }

  // লগইন ছাড়া আর কিছু করা যাবে না। টোকেন ঠিক ও অ্যাডমিন চালু কিনা দেখা হচ্ছে।
  var me = adminCurrentAccount(d.token);
  if (!me) {
    return reply(false, "অনুমতি নেই। আবার অ্যাডমিন লগইন করুন।", { code: "AUTH" });
  }
  adminActor = me.username;

  // অ্যাডমিন অ্যাকাউন্ট সংক্রান্ত (AdminAccounts.gs)
  if (action === "adminMe") {
    return adminMe(me);
  }
  if (action === "adminListAdmins") {
    return adminListAdmins(me);
  }
  if (action === "adminAddAdmin") {
    return adminAddAdmin(me, d);
  }
  if (action === "adminSetAdminStatus") {
    return adminSetAdminStatus(me, d);
  }
  if (action === "adminResetAdminPassword") {
    return adminResetAdminPassword(me, d);
  }
  if (action === "adminChangePassword") {
    return adminChangePassword(me, d);
  }

  if (action === "adminLogout") {
    adminDeleteToken(d.token);
    return reply(true, "ok");
  }
  if (action === "adminStats") {
    return adminStats();
  }
  if (action === "adminList") {
    return adminList(d);
  }
  if (action === "adminGet") {
    return adminGet(d);
  }
  if (action === "adminUpdate") {
    return adminUpdate(d);
  }
  if (action === "adminDelete") {
    return adminDelete(d);
  }
  if (action === "adminResetPassword") {
    return adminResetPassword(d);
  }
  if (action === "adminResendEmail") {
    return adminResendEmail(d);
  }
  if (action === "adminGetSettings") {
    return reply(true, "ok", { settings: adminReadSettings() });
  }
  if (action === "adminSaveSettings") {
    return adminSaveSettings(d);
  }
  if (action === "adminActivity") {
    return adminActivity();
  }

  // ইমেইল নিয়ন্ত্রণ (AdminMail.gs ফাইল থাকলে)
  if (action.indexOf("adminMail") === 0 && typeof adminMailHandle === "function") {
    return adminMailHandle(me, d);
  }

  return reply(false, "অজানা অনুরোধ।");
}

// Code.gs এর ফাংশনের নাম দুই ভার্সনে আলাদা, তাই দুটোই সামলানো হলো
function adminDeleteToken(token) {
  if (typeof deleteSession === "function") {
    deleteSession(token);
  } else {
    deleteSessionByToken(token);
  }
}

// =========================================================
// ৪. পরিসংখ্যান (ওভারভিউ)
// =========================================================
function adminStats() {
  var sheet = adminGetSheet();
  var people = adminReadAll(sheet);

  var today = Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd");
  var mailOn = adminMailSystemOn(sheet);

  var stats = {
    total: people.length,
    today: 0,
    mailSystemOn: mailOn,
    mail: { sent: 0, pending: 0, failed: 0, skipped: 0 },
    category: [],
    classes: [],
    gender: [],
    division: [],
    topInstitutes: [],
    last7: []
  };

  var byCategory = {};
  var byClass = {};
  var byGender = {};
  var byDivision = {};
  var byInstitute = {};
  var byDate = {};

  for (var i = 0; i < people.length; i++) {
    var p = people[i];

    adminCount(byCategory, p.category);
    adminCount(byClass, p.cls);
    adminCount(byGender, p.gender);
    adminCount(byDivision, p.division);

    // একই প্রতিষ্ঠানের নাম বড়/ছোট হাতের অক্ষরে আলাদা হলেও একসাথে গোনা
    var instKey = p.inst.trim().toLowerCase();
    if (instKey !== "") {
      if (!byInstitute[instKey]) {
        byInstitute[instKey] = { label: p.inst.trim(), value: 0 };
      }
      byInstitute[instKey].value = byInstitute[instKey].value + 1;
    }

    var day = p.createdAt.substring(0, 10);
    adminCount(byDate, day);
    if (day === today) {
      stats.today = stats.today + 1;
    }

    if (mailOn) {
      var state = adminMailState(p.emailStatus);
      stats.mail[state] = stats.mail[state] + 1;
    }
  }

  // ক্যাটাগরি নির্দিষ্ট ক্রমে
  for (var c = 0; c < ADMIN_CATEGORIES.length; c++) {
    stats.category.push({ label: ADMIN_CATEGORIES[c], value: byCategory[ADMIN_CATEGORIES[c]] || 0 });
  }

  // শ্রেণি ৩ থেকে ১২ পর্যন্ত
  for (var n = 3; n <= 12; n++) {
    stats.classes.push({ label: "Class " + n, value: byClass["Class " + n] || 0 });
  }

  stats.gender = adminSortedList(byGender, 10);
  stats.division = adminSortedList(byDivision, 10);

  var instList = [];
  for (var key in byInstitute) {
    instList.push(byInstitute[key]);
  }
  instList.sort(function (a, b) { return b.value - a.value; });
  stats.topInstitutes = instList.slice(0, 5);

  // শেষ ৭ দিনের রেজিস্ট্রেশন
  for (var k = 6; k >= 0; k--) {
    var date = Utilities.formatDate(new Date(new Date().getTime() - k * 86400000), "Asia/Dhaka", "yyyy-MM-dd");
    stats.last7.push({ label: date, value: byDate[date] || 0 });
  }

  return reply(true, "ok", { stats: stats });
}

// =========================================================
// ৫. প্রতিযোগীদের তালিকা (খোঁজা, ফিল্টার, সাজানো, পাতা)
// =========================================================
function adminList(d) {
  var sheet = adminGetSheet();
  var people = adminReadAll(sheet);

  var search = String(d.search || "").trim().toLowerCase();
  var category = String(d.category || "");
  var cls = String(d.cls || "");
  var gender = String(d.gender || "");
  var division = String(d.division || "");
  var mail = String(d.mail || "");

  var found = [];

  for (var i = 0; i < people.length; i++) {
    var p = people[i];

    if (category !== "" && p.category !== category) { continue; }
    if (cls !== "" && p.cls !== cls) { continue; }
    if (gender !== "" && p.gender !== gender) { continue; }
    if (division !== "" && p.division !== division) { continue; }
    if (mail !== "" && adminMailState(p.emailStatus) !== mail) { continue; }

    if (search !== "") {
      var text = (p.candidateId + " " + p.name + " " + p.inst + " " + p.email + " " + p.mobile).toLowerCase();
      if (text.indexOf(search) === -1) { continue; }
    }

    found.push(p);
  }

  // সাজানো
  var sort = String(d.sort || "newest");

  if (sort === "oldest") {
    found.sort(function (a, b) { return a.rowNumber - b.rowNumber; });
  } else if (sort === "name") {
    found.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
  } else if (sort === "class") {
    found.sort(function (a, b) { return adminClassNumber(a.cls) - adminClassNumber(b.cls); });
  } else {
    found.sort(function (a, b) { return b.rowNumber - a.rowNumber; }); // নতুন আগে
  }

  var total = found.length;
  var rows;
  var page = 1;
  var pageSize = 10;

  if (d.all === true) {
    // CSV ডাউনলোডের জন্য সবাইকে (সর্বোচ্চ ৫০০০)
    rows = found.slice(0, 5000);
    pageSize = rows.length;
  } else {
    pageSize = Math.min(Math.max(Number(d.pageSize) || 10, 1), 100);
    var pages = Math.max(Math.ceil(total / pageSize), 1);
    page = Math.min(Math.max(Number(d.page) || 1, 1), pages);
    rows = found.slice((page - 1) * pageSize, page * pageSize);
  }

  var out = [];
  for (var r = 0; r < rows.length; r++) {
    out.push(adminPublicRow(rows[r]));
  }

  return reply(true, "ok", { total: total, page: page, pageSize: pageSize, rows: out });
}

// =========================================================
// ৬. একজনের পুরো তথ্য
// =========================================================
function adminGet(d) {
  var found = adminFindRow(adminGetSheet(), d.candidateId);

  if (!found) {
    return reply(false, "প্রতিযোগীকে পাওয়া যায়নি।");
  }

  return reply(true, "ok", { person: adminPublicRow(found.person) });
}

// =========================================================
// ৭. তথ্য সম্পাদনা
// =========================================================
function adminUpdate(d) {
  var f = d.fields || {};

  var name = String(f.name || "").trim();
  var inst = String(f.inst || "").trim();
  var email = String(f.email || "").trim().toLowerCase();
  var mobile = String(f.mobile || "").trim();
  var cls = String(f.cls || "").trim();
  var gender = String(f.gender || "").trim();
  var dob = String(f.dob || "").trim();
  var division = String(f.division || "").trim();
  var district = String(f.district || "").trim();
  var upazila = String(f.upazila || "").trim();

  // যাচাই
  if (name.length < 3) { return reply(false, "নাম কমপক্ষে ৩ অক্ষরের হতে হবে।"); }
  if (inst.length < 2) { return reply(false, "প্রতিষ্ঠানের নাম লিখুন।"); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { return reply(false, "সঠিক ইমেইল দিন।"); }
  if (!/^01[3-9][0-9]{8}$/.test(mobile)) { return reply(false, "সঠিক মোবাইল নম্বর দিন (০১ দিয়ে শুরু, ১১ সংখ্যা)।"); }
  if (!ADMIN_CLASS_CATEGORY[cls]) { return reply(false, "শ্রেণি সঠিক নয়।"); }
  if (gender !== "Male" && gender !== "Female" && gender !== "Other") { return reply(false, "লিঙ্গ সঠিক নয়।"); }
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dob)) { return reply(false, "জন্ম তারিখ সঠিক নয়।"); }
  if (division === "" || district === "" || upazila === "") { return reply(false, "ঠিকানা পূরণ করুন।"); }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    var sheet = adminGetSheet();
    var found = adminFindRow(sheet, d.candidateId);

    if (!found) {
      return reply(false, "প্রতিযোগীকে পাওয়া যায়নি।");
    }

    // অন্য কারো সাথে ইমেইল বা মোবাইল মিলে যাচ্ছে কিনা
    var people = adminReadAll(sheet);
    for (var i = 0; i < people.length; i++) {
      var other = people[i];
      if (other.candidateId === found.person.candidateId) { continue; }

      if (other.email.toLowerCase() === email) {
        return reply(false, "এই ইমেইল অন্য একজন ব্যবহার করছেন।");
      }
      if (other.mobile === mobile) {
        return reply(false, "এই মোবাইল নম্বর অন্য একজন ব্যবহার করছেন।");
      }
    }

    // কলাম ৩ থেকে ১৩ পর্যন্ত (নাম থেকে উপজেলা) নতুন তথ্য বসানো
    var range = sheet.getRange(found.person.rowNumber, 3, 1, 11);
    range.setNumberFormat("@");
    range.setValues([[name, inst, email, mobile, cls, ADMIN_CLASS_CATEGORY[cls], gender, dob, division, district, upazila]]);

    adminLog("তথ্য সম্পাদনা", found.person.candidateId, name);
  } finally {
    lock.releaseLock();
  }

  return reply(true, "ok");
}

// =========================================================
// ৮. মুছে ফেলা
// =========================================================
function adminDelete(d) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    var sheet = adminGetSheet();
    var found = adminFindRow(sheet, d.candidateId);

    if (!found) {
      return reply(false, "প্রতিযোগীকে পাওয়া যায়নি।");
    }

    sheet.deleteRow(found.person.rowNumber);
    deleteSessionsOf(found.person.candidateId); // Code.gs এর ফাংশন: তার লগইন বাতিল

    adminLog("মুছে ফেলা", found.person.candidateId, found.person.name);
  } finally {
    lock.releaseLock();
  }

  return reply(true, "ok");
}

// =========================================================
// ৯. প্রতিযোগীর পাসওয়ার্ড রিসেট
// =========================================================
function adminResetPassword(d) {
  var newPassword = String(d.newPassword || "");
  var problem = checkPassword(newPassword);

  if (problem) {
    return reply(false, problem);
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    var sheet = adminGetSheet();
    var found = adminFindRow(sheet, d.candidateId);

    if (!found) {
      return reply(false, "প্রতিযোগীকে পাওয়া যায়নি।");
    }

    sheet.getRange(found.person.rowNumber, 14).setValue(hashPassword(newPassword));
    deleteSessionsOf(found.person.candidateId);

    adminLog("পাসওয়ার্ড রিসেট", found.person.candidateId, "");
  } finally {
    lock.releaseLock();
  }

  return reply(true, "ok");
}

// =========================================================
// ১০. ওয়েলকাম মেইল আবার পাঠানো (Mail.gs এর জন্য চিহ্ন মুছে দেওয়া)
// =========================================================
function adminResendEmail(d) {
  var sheet = adminGetSheet();

  if (!adminMailSystemOn(sheet)) {
    return reply(false, "মেইল সিস্টেম (Mail.gs) চালু নেই, তাই মেইল পাঠানো যাবে না।");
  }

  var found = adminFindRow(sheet, d.candidateId);

  if (!found) {
    return reply(false, "প্রতিযোগীকে পাওয়া যায়নি।");
  }

  // স্ট্যাটাস ফাঁকা করলে Mail.gs পরের মিনিটে নিজে মেইল পাঠিয়ে দেবে
  sheet.getRange(found.person.rowNumber, 15).setNumberFormat("@");
  sheet.getRange(found.person.rowNumber, 15).setValue("");

  adminLog("মেইল আবার পাঠানো", found.person.candidateId, found.person.email);

  return reply(true, "ok");
}

// =========================================================
// ১১. সেটিংস (রেজিস্ট্রেশন চালু/বন্ধ, শেষ তারিখ)
// =========================================================

// সেটিংস পড়া (সেভ করা না থাকলে ডিফল্ট)
function adminReadSettings() {
  var text = PropertiesService.getScriptProperties().getProperty("adminSettings");
  var settings = { registrationOpen: true, deadline: "", closedMessage: "" };

  if (text) {
    try {
      var saved = JSON.parse(text);
      settings.registrationOpen = (saved.registrationOpen !== false);
      settings.deadline = String(saved.deadline || "");
      settings.closedMessage = String(saved.closedMessage || "");
    } catch (error) {
      // সেভ করা লেখা নষ্ট হলে ডিফল্টই থাকবে
    }
  }

  return settings;
}

function adminSaveSettings(d) {
  var s = d.settings || {};
  var deadline = String(s.deadline || "").trim();

  if (deadline !== "" && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(deadline)) {
    return reply(false, "শেষ তারিখ সঠিক নয়।");
  }

  var settings = {
    registrationOpen: (s.registrationOpen !== false),
    deadline: deadline,
    closedMessage: String(s.closedMessage || "").trim().slice(0, 200)
  };

  PropertiesService.getScriptProperties().setProperty("adminSettings", JSON.stringify(settings));

  var summary = settings.registrationOpen ? "চালু" : "বন্ধ";
  if (settings.deadline !== "") {
    summary = summary + ", শেষ তারিখ " + settings.deadline;
  }
  adminLog("সেটিংস পরিবর্তন", "রেজিস্ট্রেশন", summary);

  return reply(true, "ok", { settings: settings });
}

// Code.gs এর register ফাংশন এটা ডাকে। রেজিস্ট্রেশন বন্ধ থাকলে বার্তা ফেরত দেয়, চালু থাকলে ফাঁকা।
function registrationClosedMessage() {
  var settings = adminReadSettings();

  if (settings.registrationOpen === false) {
    return settings.closedMessage || "রেজিস্ট্রেশন বর্তমানে বন্ধ আছে।";
  }

  if (settings.deadline !== "") {
    var today = Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd");

    if (today > settings.deadline) {
      return settings.closedMessage || "রেজিস্ট্রেশনের সময়সীমা শেষ হয়ে গেছে।";
    }
  }

  return "";
}

// =========================================================
// ১২. অ্যাডমিনের কাজের লগ
// =========================================================
function adminLog(action, target, details) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(ADMIN_LOG_SHEET);

  if (!sheet) {
    sheet = ss.insertSheet(ADMIN_LOG_SHEET);
    sheet.getRange(1, 1, 1, 5).setValues([["Time", "Action", "Target", "Details", "Admin"]]);
    sheet.getRange(1, 1, 1, 5).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  var time = Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd HH:mm:ss");
  var row = sheet.getLastRow() + 1;

  sheet.getRange(row, 1, 1, 5).setNumberFormat("@");
  sheet.getRange(row, 1, 1, 5).setValues([[time, action, target, String(details).slice(0, 200), adminActor]]);
}

// শেষ ৩০টা কাজ (নতুন আগে)
function adminActivity() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ADMIN_LOG_SHEET);
  var list = [];

  if (sheet && sheet.getLastRow() >= 2) {
    var last = sheet.getLastRow();
    var first = Math.max(2, last - 29);
    var values = sheet.getRange(first, 1, last - first + 1, 5).getValues();

    for (var i = values.length - 1; i >= 0; i--) {
      list.push({
        time: String(values[i][0]),
        action: String(values[i][1]),
        target: String(values[i][2]),
        details: String(values[i][3]),
        admin: String(values[i][4])
      });
    }
  }

  return reply(true, "ok", { activity: list });
}

// =========================================================
// সাহায্যকারী ফাংশনগুলো
// =========================================================

function adminGetSheet() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ADMIN_REG_SHEET);

  if (!sheet) {
    // কেউ এখনো রেজিস্ট্রেশন করেনি। Code.gs এর getSheet() হেডার সহ ট্যাব বানিয়ে দেয়।
    sheet = getSheet();
  }

  return sheet;
}

// মেইল সিস্টেম (Mail.gs) সেটআপ করা আছে কিনা: ১৫ নম্বর কলামে হেডার থাকলে আছে
function adminMailSystemOn(sheet) {
  if (sheet.getMaxColumns() < 15 || sheet.getLastRow() < 1) {
    return false;
  }
  return String(sheet.getRange(1, 15).getValue()) === "Email Sent";
}

// মেইলের স্ট্যাটাস লেখাকে ৪ ভাগে ফেলা: sent / pending / failed / skipped
function adminMailState(status) {
  var s = String(status || "");

  if (s.indexOf("Sent") === 0) { return "sent"; }
  if (s.indexOf("Skipped") === 0) { return "skipped"; }
  if (s.indexOf("Failed") === 0) { return "failed"; }
  return "pending"; // ফাঁকা বা Retry
}

// শিটের সব সারি পড়ে প্রতিটাকে একটা অবজেক্ট বানানো
function adminReadAll(sheet) {
  var last = sheet.getLastRow();
  var people = [];

  if (last < 2) {
    return people;
  }

  var columns = Math.min(15, sheet.getMaxColumns());
  var values = sheet.getRange(2, 1, last - 1, columns).getValues();

  for (var i = 0; i < values.length; i++) {
    var row = values[i];

    // অর্ধেক লেখা বা ফাঁকা সারি বাদ
    if (String(row[1]) === "") {
      continue;
    }

    var dob = row[9];
    if (dob instanceof Date) {
      dob = Utilities.formatDate(dob, "Asia/Dhaka", "yyyy-MM-dd");
    }

    people.push({
      rowNumber: i + 2,
      createdAt: String(row[0]),
      candidateId: String(row[1]),
      name: String(row[2]),
      inst: String(row[3]),
      email: String(row[4]),
      mobile: String(row[5]),
      cls: String(row[6]),
      // ক্যাটাগরি শ্রেণি থেকে নিজে ঠিক করা হয় (ব্রাউজার থেকে আসা মানের উপর ভরসা না করে)
      category: ADMIN_CLASS_CATEGORY[String(row[6])] || String(row[7]),
      gender: String(row[8]),
      dob: String(dob),
      division: String(row[10]),
      district: String(row[11]),
      upazila: String(row[12]),
      emailStatus: String(row[14] === undefined ? "" : row[14])
    });
  }

  return people;
}

// ক্যান্ডিডেট আইডি দিয়ে সারি খোঁজা
function adminFindRow(sheet, candidateId) {
  var id = String(candidateId || "").trim().toUpperCase();

  if (id === "") {
    return null;
  }

  var people = adminReadAll(sheet);

  for (var i = 0; i < people.length; i++) {
    if (people[i].candidateId.toUpperCase() === id) {
      return { person: people[i] };
    }
  }

  return null;
}

// ব্রাউজারে পাঠানোর জন্য প্রস্তুত (rowNumber বা পাসওয়ার্ড কিছুই যায় না)
function adminPublicRow(p) {
  return {
    createdAt: p.createdAt,
    candidateId: p.candidateId,
    name: p.name,
    inst: p.inst,
    email: p.email,
    mobile: p.mobile,
    cls: p.cls,
    category: p.category,
    gender: p.gender,
    dob: p.dob,
    division: p.division,
    district: p.district,
    upazila: p.upazila,
    mailState: adminMailState(p.emailStatus),
    emailStatus: p.emailStatus
  };
}

// একটা গণনার তালিকায় ১ যোগ করা
function adminCount(counter, key) {
  var k = String(key || "").trim();

  if (k === "") {
    k = "(অজানা)";
  }
  counter[k] = (counter[k] || 0) + 1;
}

// গণনার অবজেক্টকে বেশি থেকে কম সাজিয়ে তালিকা বানানো
function adminSortedList(counter, limit) {
  var list = [];

  for (var key in counter) {
    list.push({ label: key, value: counter[key] });
  }

  list.sort(function (a, b) { return b.value - a.value; });
  return list.slice(0, limit);
}

// "Class 8" থেকে 8 বের করা (সাজানোর জন্য)
function adminClassNumber(cls) {
  return Number(String(cls).replace(/[^0-9]/g, "")) || 0;
}
