/* =========================================================
   AdminMail.gs - অ্যাডমিনের ইমেইল নিয়ন্ত্রণ

   অ্যাডমিন প্যানেলের "ইমেইল" ট্যাব থেকে:
   - নির্বাচিত গ্রুপ (ক্যাটাগরি, শ্রেণি, লিঙ্গ, বিভাগ) বা সবাইকে নিজের লেখা ইমেইল পাঠানো
   - লেখায় {{name}}, {{candidateId}}, {{class}}, {{institute}} বসালে প্রতিজনের তথ্য বসে যায়
   - আগে নিজেকে পরীক্ষামূলক মেইল পাঠানো
   - আজকের ইমেইল পাঠানোর বাকি সীমা দেখা

   সেটআপ: Apps Script এ নতুন ফাইল AdminMail বানিয়ে এই কোড পেস্ট করুন, Save করুন,
   তারপর Deploy > Manage deployments > Edit > New version > Deploy।
   (Admin.gs এর adminHandle ফাংশনে নিচের লাইনটা আগেই যোগ করা আছে কিনা দেখুন)
   ========================================================= */

var AM_SITE_NAME = "সিরাত কুইজ অলিম্পিয়াড";   // ইমেইলের প্রেরকের নাম
var AM_BATCH_SIZE = 20;                        // এক অনুরোধে সর্বোচ্চ কতজনকে পাঠাবে
var AM_MAX_SUBJECT = 150;
var AM_MAX_BODY = 5000;

// =========================================================
// Admin.gs থেকে ডাকা হয় (me = বর্তমান অ্যাডমিন)
// =========================================================
function adminMailHandle(me, d) {
  if (d.action === "adminMailQuota") {
    return adminMailQuota();
  }
  if (d.action === "adminMailPreview") {
    return adminMailPreview(d);
  }
  if (d.action === "adminMailSend") {
    return adminMailSend(me, d);
  }
  if (d.action === "adminMailTest") {
    return adminMailTest(me, d);
  }
  return reply(false, "অজানা অনুরোধ।");
}

// আজকের বাকি সীমা
function adminMailQuota() {
  var left = 0;

  try {
    left = MailApp.getRemainingDailyQuota();
  } catch (error) {
    return reply(false, "ইমেইল পাঠানোর অনুমতি নেই। Apps Script এ Authorize করুন।");
  }

  return reply(true, "ok", { quota: left });
}

// কতজন পাবে তার সংখ্যা ও প্রথম কয়েকজনের নাম (পাঠানোর আগে দেখার জন্য)
function adminMailPreview(d) {
  var list = adminMailRecipients(d);
  var sample = [];

  for (var i = 0; i < list.length && i < 5; i++) {
    sample.push(list[i].name + " <" + list[i].email + ">");
  }

  var quota = 0;
  try {
    quota = MailApp.getRemainingDailyQuota();
  } catch (error) {
    quota = 0;
  }

  return reply(true, "ok", { count: list.length, sample: sample, quota: quota });
}

// একটা ব্যাচ (অফসেট থেকে AM_BATCH_SIZE জন) পাঠানো। ব্রাউজার বারবার ডেকে সবাইকে পাঠায়।
function adminMailSend(me, d) {
  var subject = String(d.subject || "").trim();
  var body = String(d.body || "").trim();

  var problem = adminMailCheckText(subject, body);
  if (problem) {
    return reply(false, problem);
  }

  var list = adminMailRecipients(d);
  var offset = Math.max(Number(d.offset) || 0, 0);
  var batch = list.slice(offset, offset + AM_BATCH_SIZE);

  var sent = 0;
  var failed = 0;
  var stopped = false;

  for (var i = 0; i < batch.length; i++) {
    // দিনের সীমা শেষ হলে থামা (বাকিরা পরে পাবে না, অ্যাডমিনকে জানানো হবে)
    if (MailApp.getRemainingDailyQuota() < 1) {
      stopped = true;
      break;
    }

    try {
      adminMailSendOne(batch[i], subject, body);
      sent = sent + 1;
    } catch (error) {
      failed = failed + 1;
    }
  }

  var nextOffset = offset + batch.length;
  var done = stopped || nextOffset >= list.length;

  // শেষ ব্যাচে একবার কাজের লগ লেখা
  if (done) {
    adminLog("ইমেইল পাঠানো", "মোট " + list.length + " জন", subject);
  }

  return reply(true, "ok", {
    sent: sent,
    failed: failed,
    total: list.length,
    nextOffset: nextOffset,
    done: done,
    stoppedByQuota: stopped
  });
}

// নিজেকে (অ্যাডমিনের নিজের ইমেইলে বা দেওয়া ইমেইলে) নমুনা পাঠানো
function adminMailTest(me, d) {
  var subject = String(d.subject || "").trim();
  var body = String(d.body || "").trim();

  var problem = adminMailCheckText(subject, body);
  if (problem) {
    return reply(false, problem);
  }

  var to = String(me.email || "").trim();
  if (to === "") {
    to = Session.getEffectiveUser().getEmail();
  }

  var sample = { name: "নমুনা প্রতিযোগী", email: to, candidateId: "SQO-00000", cls: "Class 8", inst: "নমুনা স্কুল" };

  try {
    adminMailSendOne(sample, "[পরীক্ষা] " + subject, body);
  } catch (error) {
    return reply(false, "ইমেইল পাঠানো যায়নি। Apps Script এ অনুমতি (Authorize) ও দিনের সীমা দেখুন।");
  }

  return reply(true, "ok", { to: to });
}

// =========================================================
// সাহায্যকারী ফাংশন
// =========================================================

function adminMailCheckText(subject, body) {
  if (subject === "") {
    return "বিষয় (Subject) লিখুন।";
  }
  if (body === "") {
    return "ইমেইলের লেখা লিখুন।";
  }
  if (subject.length > AM_MAX_SUBJECT) {
    return "বিষয় সর্বোচ্চ " + AM_MAX_SUBJECT + " অক্ষরের হতে পারে।";
  }
  if (body.length > AM_MAX_BODY) {
    return "লেখা সর্বোচ্চ " + AM_MAX_BODY + " অক্ষরের হতে পারে।";
  }
  return "";
}

// ফিল্টার অনুযায়ী প্রাপকদের তালিকা (পুরনো রেজিস্ট্রেশন আগে, তাই ক্রম স্থির থাকে)
function adminMailRecipients(d) {
  var people = adminReadAll(adminGetSheet()); // Admin.gs এর ফাংশন
  var list = [];

  var category = String(d.category || "");
  var cls = String(d.cls || "");
  var gender = String(d.gender || "");
  var division = String(d.division || "");
  var mail = String(d.mail || "");

  for (var i = 0; i < people.length; i++) {
    var p = people[i];

    if (category !== "" && p.category !== category) { continue; }
    if (cls !== "" && p.cls !== cls) { continue; }
    if (gender !== "" && p.gender !== gender) { continue; }
    if (division !== "" && p.division !== division) { continue; }
    if (mail !== "" && adminMailState(p.emailStatus) !== mail) { continue; }

    // একটা নির্দিষ্ট প্রতিযোগীকে পাঠাতে চাইলে শুধু তাকে
    if (d.candidateId && String(d.candidateId).toUpperCase() !== p.candidateId.toUpperCase()) { continue; }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email)) { continue; }

    list.push({ name: p.name, email: p.email, candidateId: p.candidateId, cls: p.cls, inst: p.inst });
  }

  return list;
}

// একজনকে ইমেইল পাঠানো: {{name}} ইত্যাদি বসানো, লেখা নিরাপদ (HTML escape) করা
function adminMailSendOne(person, subject, body) {
  var plain = adminMailFill(body, person, false);
  var html = adminMailFill(body, person, true);

  // নতুন লাইনকে <br> করা (escape এর পরে)
  html = html.replace(/\r?\n/g, "<br>");

  var page =
    '<div style="background:#f3f8f4;padding:20px 10px;font-family:Arial,Helvetica,sans-serif;">' +
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d6e6db;border-radius:14px;overflow:hidden;">' +
    '<div style="background:#e0f1e7;padding:16px 20px;border-bottom:1px solid #d6e6db;font-size:17px;font-weight:700;color:#23805a;">' + amEscape(AM_SITE_NAME) + '</div>' +
    '<div style="padding:20px;color:#1e3a2f;font-size:15px;line-height:1.75;">' + html + '</div>' +
    '</div></div>';

  MailApp.sendEmail({
    to: person.email,
    subject: adminMailFill(subject, person, false),
    body: plain,
    htmlBody: page,
    name: AM_SITE_NAME
  });
}

// লেখার ভিতরে {{name}} {{candidateId}} {{class}} {{institute}} বসানো
function adminMailFill(text, person, escapeHtml) {
  var values = {
    name: person.name,
    candidateId: person.candidateId,
    "class": person.cls,
    institute: person.inst
  };

  // আগে পুরো লেখা escape (যদি HTML হয়), তারপর প্রতিজনের মান escape করে বসানো
  var result = escapeHtml ? amEscape(text) : String(text);

  for (var key in values) {
    var value = escapeHtml ? amEscape(values[key]) : String(values[key]);
    result = result.split("{{" + key + "}}").join(value);
  }

  return result;
}

// ইমেইলের HTML এ ব্যবহারকারীর লেখা নিরাপদে বসানোর জন্য
// (কেউ নামের জায়গায় HTML লিখলে সেটা ইমেইলে চলবে না)
function amEscape(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
