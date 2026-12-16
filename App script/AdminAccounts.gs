/* =========================================================
   AdminAccounts.gs - অ্যাডমিনদের তথ্য (আলাদা শিট ট্যাব "Admins")

   প্রতিটা অ্যাডমিনের জন্য শিটে একটা সারি থাকে:
   Username | Full Name | Email | Role | Status | Password (Hashed) | Created At | Last Login

   Role:   owner = মূল অ্যাডমিন (নতুন অ্যাডমিন যোগ/বন্ধ করতে পারে)
           admin = সাধারণ অ্যাডমিন
   Status: active = চালু, disabled = বন্ধ (লগইন করতে পারবে না)

   পাসওয়ার্ড কখনো সরাসরি রাখা হয় না, শুধু হ্যাশ (এনক্রিপ্ট করা রূপ)।

   সেটআপ (একবারই):
   ১. Apps Script এ নতুন Script ফাইল খুলে নাম দিন AdminAccounts, এই কোড পেস্ট করুন
   ২. নিচের ADMIN_SETUP_* চারটা ঠিক করুন (পাসওয়ার্ড কমপক্ষে ১০ অক্ষর, বড়/ছোট হাতের অক্ষর ও সংখ্যা সহ)
   ৩. Save করে setupAdmin বেছে ▶ Run চাপুন
   ৪. কাজ শেষে ADMIN_SETUP_PASSWORD ফাঁকা করে Save করুন
   ৫. Deploy > Manage deployments > Edit > New version > Deploy

   এরপর নতুন অ্যাডমিন যোগ, বন্ধ বা পাসওয়ার্ড বদলানো অ্যাডমিন প্যানেল থেকেই করা যাবে।
   আগে Admin.gs দিয়ে অ্যাডমিন বানানো থাকলে সেটা নিজে থেকে এই শিটে চলে আসবে।
   ========================================================= */

var ADMIN_SETUP_USERNAME = "admin";
var ADMIN_SETUP_PASSWORD = "";
var ADMIN_SETUP_NAME = "মূল অ্যাডমিন";
var ADMIN_SETUP_EMAIL = "";

var ACC_SHEET = "Admins";
var ACC_HEADERS = ["Username", "Full Name", "Email", "Role", "Status", "Password (Hashed)", "Created At", "Last Login"];

// কোন তথ্য কততম কলামে
var ACC_USER = 1;
var ACC_NAME = 2;
var ACC_EMAIL = 3;
var ACC_ROLE = 4;
var ACC_STATUS = 5;
var ACC_PASS = 6;
var ACC_CREATED = 7;
var ACC_LAST = 8;

// =========================================================
// ১. প্রথম অ্যাডমিন (মূল অ্যাডমিন) তৈরি
// =========================================================
function setupAdmin() {
  var username = String(ADMIN_SETUP_USERNAME).trim().toLowerCase();
  var password = String(ADMIN_SETUP_PASSWORD);

  if (!/^[a-z0-9_.]{3,30}$/.test(username)) {
    throw new Error("ইউজারনেম ৩-৩০ অক্ষরের হতে হবে (ছোট হাতের ইংরেজি অক্ষর, সংখ্যা, _ বা .)।");
  }
  if (password === "") {
    throw new Error("ADMIN_SETUP_PASSWORD এ পাসওয়ার্ড লিখে Save করে আবার Run করুন।");
  }

  var problem = accountPasswordProblem(password);
  if (problem) {
    throw new Error(problem);
  }

  var sheet = accountsSheet();
  var existing = adminFindAccount(username);
  var hash = hashPassword(password); // Code.gs এর ফাংশন

  if (existing) {
    // একই ইউজারনেম আগে থাকলে শুধু পাসওয়ার্ড বদলে চালু করা
    sheet.getRange(existing.rowNumber, ACC_PASS).setValue(hash);
    sheet.getRange(existing.rowNumber, ACC_STATUS).setValue("active");
  } else {
    accountAddRow(username, String(ADMIN_SETUP_NAME), String(ADMIN_SETUP_EMAIL), "owner", hash);
  }

  Logger.log("অ্যাডমিন তৈরি/আপডেট হয়েছে। ইউজারনেম: " + username);
  Logger.log("এখন ADMIN_SETUP_PASSWORD এর লেখা মুছে ফাঁকা করে Save করুন।");
}

// =========================================================
// ২. শিট ও সারি সংক্রান্ত সাহায্যকারী ফাংশন
// =========================================================

// Admins ট্যাব খুঁজে নেওয়া, না থাকলে হেডার সহ বানানো।
// আগের ভার্সনের (Script Properties এ রাখা) অ্যাডমিন থাকলে এখানে সরিয়ে আনা।
function accountsSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(ACC_SHEET);

  if (!sheet) {
    sheet = ss.insertSheet(ACC_SHEET);
    sheet.getRange(1, 1, 1, ACC_HEADERS.length).setValues([ACC_HEADERS]);
    sheet.getRange(1, 1, 1, ACC_HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);

    var props = PropertiesService.getScriptProperties();
    var oldUser = props.getProperty("adminUser");
    var oldHash = props.getProperty("adminHash");

    if (oldUser && oldHash) {
      accountAddRow(oldUser, "মূল অ্যাডমিন", "", "owner", oldHash, sheet);
      props.deleteProperty("adminUser");
      props.deleteProperty("adminHash");
    }
  }

  return sheet;
}

// নতুন সারি যোগ করা
function accountAddRow(username, name, email, role, hash, sheetOrNull) {
  var sheet = sheetOrNull || accountsSheet();
  var now = Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd HH:mm:ss");
  var row = sheet.getLastRow() + 1;

  sheet.getRange(row, 1, 1, ACC_HEADERS.length).setNumberFormat("@");
  sheet.getRange(row, 1, 1, ACC_HEADERS.length).setValues([[username, name, email, role, "active", hash, now, ""]]);
}

// শিটের সব অ্যাডমিন (হ্যাশ সহ, শুধু সার্ভারের ভিতরে ব্যবহারের জন্য)
function accountsAll() {
  var sheet = accountsSheet();
  var last = sheet.getLastRow();
  var list = [];

  if (last < 2) {
    return list;
  }

  var values = sheet.getRange(2, 1, last - 1, ACC_HEADERS.length).getValues();

  for (var i = 0; i < values.length; i++) {
    var v = values[i];

    if (String(v[ACC_USER - 1]) === "") {
      continue;
    }

    list.push({
      rowNumber: i + 2,
      username: String(v[ACC_USER - 1]),
      name: String(v[ACC_NAME - 1]),
      email: String(v[ACC_EMAIL - 1]),
      role: String(v[ACC_ROLE - 1]),
      status: String(v[ACC_STATUS - 1]),
      hash: String(v[ACC_PASS - 1]),
      createdAt: String(v[ACC_CREATED - 1]),
      lastLogin: String(v[ACC_LAST - 1])
    });
  }

  return list;
}

// ইউজারনেম দিয়ে একজনকে খোঁজা (না পেলে null)
function adminFindAccount(username) {
  var name = String(username || "").trim().toLowerCase();
  var all = accountsAll();

  for (var i = 0; i < all.length; i++) {
    if (all[i].username.toLowerCase() === name) {
      return all[i];
    }
  }

  return null;
}

// লগইন টোকেন থেকে বর্তমান অ্যাডমিনকে বের করা। টোকেন ভুল হলে বা অ্যাডমিন বন্ধ হলে null।
function adminCurrentAccount(token) {
  var cid = getSession(token); // Code.gs এর ফাংশন
  var prefix = ADMIN_CID + ":";

  if (cid.indexOf(prefix) !== 0) {
    return null;
  }

  var account = adminFindAccount(cid.slice(prefix.length));

  if (!account || account.status !== "active") {
    return null; // বন্ধ করা অ্যাডমিনের চলমান লগইনও সঙ্গে সঙ্গে অচল
  }

  return account;
}

// ব্রাউজারে পাঠানোর জন্য (হ্যাশ ছাড়া)
function accountPublic(a) {
  return {
    username: a.username,
    name: a.name,
    email: a.email,
    role: a.role,
    status: a.status,
    createdAt: a.createdAt,
    lastLogin: a.lastLogin
  };
}

// অ্যাডমিনের পাসওয়ার্ড কমপক্ষে ১০ অক্ষর, বড়/ছোট হাতের অক্ষর ও সংখ্যা সহ
function accountPasswordProblem(password) {
  if (String(password).length < 10) {
    return "অ্যাডমিনের পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের হতে হবে।";
  }
  return checkPassword(String(password)); // Code.gs এর ফাংশন
}

// সক্রিয় মূল অ্যাডমিন (owner) কয়জন
function accountActiveOwners() {
  var all = accountsAll();
  var count = 0;

  for (var i = 0; i < all.length; i++) {
    if (all[i].role === "owner" && all[i].status === "active") {
      count = count + 1;
    }
  }

  return count;
}

// =========================================================
// ৩. অ্যাডমিন ব্যবস্থাপনার কাজ (Admin.gs এর adminHandle থেকে ডাকা হয়)
//    me = এখন যে অ্যাডমিন কাজটা করছে
// =========================================================

function adminLogin(d) {
  var all = accountsAll();

  if (all.length === 0) {
    return reply(false, "অ্যাডমিন এখনো সেটআপ করা হয়নি। AdminAccounts.gs এ setupAdmin চালান।");
  }

  var username = String(d.username || "").trim().toLowerCase();
  var password = String(d.password || "");

  // প্রতিটা ইউজারনেমের জন্য আলাদা গণনা (একজনকে আটকালে বাকিরা আটকায় না)
  var cache = CacheService.getScriptCache();
  var failKey = "adminfail_" + shortHash(username); // Code.gs এর ফাংশন
  var fails = Number(cache.get(failKey)) || 0;

  if (fails >= ADMIN_MAX_TRIES) {
    return reply(false, "অনেকবার ভুল হয়েছে। " + ADMIN_LOCK_MIN + " মিনিট পরে চেষ্টা করুন।");
  }

  var account = adminFindAccount(username);

  // ইউজারনেম না মিললেও একটা নকল হ্যাশের সাথে মেলানো হয় (সময় দেখে অনুমান ঠেকাতে)
  var hashToCheck = account ? account.hash : "0000000000000000:0000000000000000000000000000000000000000000000000000000000000000";
  var passwordOk = verifyPassword(hashToCheck, password);

  if (!account || !passwordOk || account.status !== "active") {
    cache.put(failKey, String(fails + 1), ADMIN_LOCK_MIN * 60);
    var left = ADMIN_MAX_TRIES - (fails + 1);

    if (account && passwordOk && account.status !== "active") {
      return reply(false, "এই অ্যাডমিন অ্যাকাউন্ট বন্ধ করা আছে। মূল অ্যাডমিনের সাথে যোগাযোগ করুন।");
    }
    if (left <= 0) {
      return reply(false, ADMIN_MAX_TRIES + " বার ভুল হয়েছে। " + ADMIN_LOCK_MIN + " মিনিট অপেক্ষা করুন।");
    }
    return reply(false, "ইউজারনেম বা পাসওয়ার্ড ভুল। বাকি চেষ্টা: " + left);
  }

  cache.remove(failKey);

  var token = createSession(ADMIN_CID + ":" + account.username, ADMIN_SESSION_HOURS / 24); // Code.gs এর ফাংশন

  // শেষ লগইনের সময় লিখে রাখা
  accountsSheet().getRange(account.rowNumber, ACC_LAST).setValue(Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd HH:mm:ss"));

  adminActor = account.username;
  adminLog("লগইন", "-", "");

  return reply(true, "ok", { token: token, username: account.username, name: account.name, role: account.role });
}

function adminMe(me) {
  return reply(true, "ok", { me: accountPublic(me) });
}

function adminListAdmins(me) {
  if (me.role !== "owner") {
    return reply(false, "শুধু মূল অ্যাডমিন এটা দেখতে পারেন।");
  }

  var all = accountsAll();
  var list = [];

  for (var i = 0; i < all.length; i++) {
    list.push(accountPublic(all[i]));
  }

  return reply(true, "ok", { admins: list });
}

function adminAddAdmin(me, d) {
  if (me.role !== "owner") {
    return reply(false, "শুধু মূল অ্যাডমিন নতুন অ্যাডমিন যোগ করতে পারেন।");
  }

  var username = String(d.username || "").trim().toLowerCase();
  var name = String(d.name || "").trim();
  var email = String(d.email || "").trim().toLowerCase();
  var role = (d.role === "owner") ? "owner" : "admin";
  var password = String(d.password || "");

  if (!/^[a-z0-9_.]{3,30}$/.test(username)) {
    return reply(false, "ইউজারনেম ৩-৩০ অক্ষরের হতে হবে (ছোট হাতের ইংরেজি অক্ষর, সংখ্যা, _ বা .)।");
  }
  if (name.length < 2) {
    return reply(false, "নাম লিখুন।");
  }
  if (email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return reply(false, "সঠিক ইমেইল দিন।");
  }

  var problem = accountPasswordProblem(password);
  if (problem) {
    return reply(false, problem);
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    if (adminFindAccount(username)) {
      return reply(false, "এই ইউজারনেম আগেই আছে।");
    }

    accountAddRow(username, name, email, role, hashPassword(password));
    adminLog("নতুন অ্যাডমিন", username, role);
  } finally {
    lock.releaseLock();
  }

  return reply(true, "ok");
}

// অ্যাডমিন চালু বা বন্ধ করা
function adminSetAdminStatus(me, d) {
  if (me.role !== "owner") {
    return reply(false, "শুধু মূল অ্যাডমিন এটা করতে পারেন।");
  }

  var status = (d.status === "disabled") ? "disabled" : "active";
  var target = adminFindAccount(d.username);

  if (!target) {
    return reply(false, "অ্যাডমিনকে পাওয়া যায়নি।");
  }
  if (target.username === me.username && status === "disabled") {
    return reply(false, "নিজেকে বন্ধ করা যাবে না।");
  }
  if (status === "disabled" && target.role === "owner" && target.status === "active" && accountActiveOwners() <= 1) {
    return reply(false, "শেষ মূল অ্যাডমিনকে বন্ধ করা যাবে না।");
  }

  accountsSheet().getRange(target.rowNumber, ACC_STATUS).setValue(status);

  if (status === "disabled") {
    deleteSessionsOf(ADMIN_CID + ":" + target.username); // Code.gs এর ফাংশন
  }

  adminLog(status === "disabled" ? "অ্যাডমিন বন্ধ" : "অ্যাডমিন চালু", target.username, "");
  return reply(true, "ok");
}

// মূল অ্যাডমিন অন্য অ্যাডমিনের পাসওয়ার্ড রিসেট করে
function adminResetAdminPassword(me, d) {
  if (me.role !== "owner") {
    return reply(false, "শুধু মূল অ্যাডমিন এটা করতে পারেন।");
  }

  var target = adminFindAccount(d.username);
  if (!target) {
    return reply(false, "অ্যাডমিনকে পাওয়া যায়নি।");
  }

  var problem = accountPasswordProblem(d.newPassword);
  if (problem) {
    return reply(false, problem);
  }

  accountsSheet().getRange(target.rowNumber, ACC_PASS).setValue(hashPassword(String(d.newPassword)));
  deleteSessionsOf(ADMIN_CID + ":" + target.username);

  adminLog("অ্যাডমিনের পাসওয়ার্ড রিসেট", target.username, "");
  return reply(true, "ok");
}

// নিজের পাসওয়ার্ড বদলানো (পুরনো পাসওয়ার্ড লাগে)
function adminChangePassword(me, d) {
  if (!verifyPassword(me.hash, String(d.oldPassword || ""))) {
    return reply(false, "পুরনো পাসওয়ার্ড ভুল।");
  }

  var problem = accountPasswordProblem(d.newPassword);
  if (problem) {
    return reply(false, problem);
  }

  accountsSheet().getRange(me.rowNumber, ACC_PASS).setValue(hashPassword(String(d.newPassword)));
  deleteSessionsOf(ADMIN_CID + ":" + me.username); // সব লগইন বাতিল, আবার ঢুকতে হবে

  adminLog("নিজের পাসওয়ার্ড বদল", me.username, "");
  return reply(true, "ok");
}
