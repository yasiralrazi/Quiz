/* =========================================================
   Mail.gs - রেজিস্ট্রেশনের পর নিজে নিজে ইমেইল পাঠানোর সিস্টেম

   এটা একদম আলাদা ফাইল। আপনার Code.gs, registration.js বা
   অন্য কোনো ফাইল বদলাতে হবে না।

   কীভাবে কাজ করে:
   - প্রতি ১ মিনিট পর পর এই ফাইল Registrations শিট দেখে
   - যাদের ইমেইল এখনো যায়নি, তাদের তথ্য সহ একটা ইমেইল পাঠায়
   - শিটের ১৫ নম্বর কলামে ("Email Sent") লিখে রাখে কাকে পাঠানো হয়েছে,
     তাই একই ব্যক্তিকে দুইবার যায় না

   সেটআপ (একবারই):
   ১. Apps Script এ বাম পাশে + চেপে Script নিয়ে নাম দিন Mail, এই পুরো কোড পেস্ট করুন
   ২. নিচের "সেটিংস" অংশ ঠিক করুন, তারপর Save (💾)
   ৩. উপরের ফাংশন তালিকা থেকে setupMailSystem বেছে ▶ Run চাপুন (প্রথমবার Authorize করতে হবে)
   ৪. testMail বেছে ▶ Run চাপুন, নিজের ইমেইলে নমুনা মেইল এসেছে কিনা দেখুন
   বন্ধ করতে চাইলে: removeMailSystem চালান
   ========================================================= */

// ---------- সেটিংস (এখানে বদলান) ----------

var MAIL_SITE_NAME = "সিরাত কুইজ অলিম্পিয়াড";   // ইমেইলে যে নাম দেখাবে
var MAIL_SITE_URL = "";             // আপনার ওয়েবসাইটের লিংক, যেমন "https://example.com" (ফাঁকা রাখলে লিংক দেখাবে না)
var MAIL_ADMIN_COPY = "";           // প্রতিটি ইমেইলের গোপন কপি (BCC) নিজের ইমেইলে পেতে চাইলে এখানে লিখুন
var MAIL_SEND_TO_OLD = false;       // false = আগে যারা রেজিস্ট্রেশন করেছে তাদের মেইল পাঠাবে না, শুধু নতুনদের
                                    // true  = আগের সবাইকেও পাঠাবে (setupMailSystem চালানোর আগে ঠিক করুন)

// ---------- সিস্টেমের সেটিং (সাধারণত বদলাতে হয় না) ----------

var MAIL_SHEET_NAME = "Registrations";   // যে ট্যাবে রেজিস্ট্রেশন জমা হয়
var MAIL_STATUS_COL = 15;                // কোন কলামে "ইমেইল গেছে কিনা" লেখা থাকবে
var MAIL_MAX_PER_RUN = 20;               // এক মিনিটে সর্বোচ্চ কয়টা মেইল পাঠাবে
var MAIL_MAX_RETRY = 3;                  // মেইল না গেলে কতবার আবার চেষ্টা করবে

// =========================================================
// ১. প্রথমবার চালানোর ফাংশন (setupMailSystem)
// =========================================================
function setupMailSystem() {
  var sheet = mailGetSheet();

  if (sheet) {
    mailEnsureStatusColumn(sheet);

    // আগের রেজিস্ট্রেশনকারীদের "Skipped" লিখে রাখা, যাতে তাদের হঠাৎ মেইল না যায়
    if (!MAIL_SEND_TO_OLD) {
      var lastRow = sheet.getLastRow();

      if (lastRow >= 2) {
        var range = sheet.getRange(2, MAIL_STATUS_COL, lastRow - 1, 1);
        var values = range.getValues();

        for (var i = 0; i < values.length; i++) {
          if (String(values[i][0]) === "") {
            values[i][0] = "Skipped (old)";
          }
        }

        range.setNumberFormat("@");
        range.setValues(values);
      }
    }
  }

  // আগের একই ট্রিগার থাকলে মুছে নতুন একটা বানানো (যাতে দুইটা না হয়)
  mailDeleteTriggers();

  ScriptApp.newTrigger("sendPendingEmails")
    .timeBased()
    .everyMinutes(1)
    .create();

  Logger.log("সেটআপ সম্পন্ন। এখন প্রতি ১ মিনিটে নতুন রেজিস্ট্রেশন দেখে ইমেইল যাবে।");
}

// =========================================================
// ২. সিস্টেম বন্ধ করার ফাংশন (removeMailSystem)
// =========================================================
function removeMailSystem() {
  mailDeleteTriggers();
  Logger.log("ইমেইল সিস্টেম বন্ধ করা হয়েছে।");
}

// =========================================================
// ৩. নমুনা মেইল পাঠিয়ে পরীক্ষা (testMail)
// =========================================================
function testMail() {
  var myEmail = Session.getEffectiveUser().getEmail();

  // একটা বানানো রেজিস্ট্রেশনের সারি (শিটে কিছু লেখা হয় না)
  var sampleRow = [
    "", "SQO-00000", "নমুনা প্রতিযোগী", "নমুনা স্কুল", myEmail, "01700000000",
    "Class 8", "Junior", "Male", "2013-05-01", "Dhaka", "Dhaka", "Savar", ""
  ];

  mailSendWelcome(sampleRow);
  Logger.log("নমুনা মেইল পাঠানো হয়েছে: " + myEmail);
}

// =========================================================
// ৪. প্রধান কাজ: নতুন রেজিস্ট্রেশনকারীদের মেইল পাঠানো
//    (ট্রিগার প্রতি মিনিটে এটা নিজে চালায়)
// =========================================================
function sendPendingEmails() {
  // দুইটা রান একসাথে চললে একজনকে দুইবার মেইল যেতে পারে, তাই লক
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) {
    return;
  }

  try {
    var sheet = mailGetSheet();
    if (!sheet) {
      return; // এখনো কেউ রেজিস্ট্রেশন করেনি
    }

    mailEnsureStatusColumn(sheet);

    var lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return;
    }

    // শুধু "ইমেইল গেছে কিনা" কলামটা পড়ে দেখা (এতে দ্রুত হয়)
    var statuses = sheet.getRange(2, MAIL_STATUS_COL, lastRow - 1, 1).getValues();
    var sentCount = 0;

    for (var i = 0; i < statuses.length; i++) {
      var status = String(statuses[i][0]);

      // যাদের মেইল পাঠানো বাকি তাদের ছাড়া বাকিদের বাদ
      if (!mailIsPending(status)) {
        continue;
      }

      // এক রানে বেশি পাঠাবে না, আর দিনের সীমা শেষ হলে থামবে
      if (sentCount >= MAIL_MAX_PER_RUN) {
        break;
      }
      if (MailApp.getRemainingDailyQuota() < 2) {
        break;
      }

      var rowNumber = i + 2;
      var row = sheet.getRange(rowNumber, 1, 1, 14).getValues()[0];

      // সারি পুরো লেখা না হয়ে থাকলে এবার বাদ, পরের মিনিটে আবার দেখবে
      if (String(row[1]) === "" || String(row[4]) === "") {
        continue;
      }

      var newStatus = "";

      try {
        mailSendWelcome(row);
        newStatus = "Sent " + Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd HH:mm");
      } catch (error) {
        newStatus = mailNextFailStatus(status, error);
      }

      sheet.getRange(rowNumber, MAIL_STATUS_COL).setNumberFormat("@");
      sheet.getRange(rowNumber, MAIL_STATUS_COL).setValue(newStatus);
      sentCount = sentCount + 1;
    }

  } finally {
    lock.releaseLock();
  }
}

// =========================================================
// ৫. একজনকে ইমেইল পাঠানোর ফাংশন
//    row: শিটের একটা সারি (১৪টা কলামের তথ্য)
// =========================================================
function mailSendWelcome(row) {
  var candidateId = String(row[1]);
  var name = String(row[2]);
  var email = String(row[4]);

  // তথ্যের তালিকা: [নাম, মান]
  var dob = row[9];
  if (dob instanceof Date) {
    dob = Utilities.formatDate(dob, "Asia/Dhaka", "yyyy-MM-dd");
  }

  var items = [
    ["ক্যান্ডিডেট আইডি", candidateId],
    ["নাম", name],
    ["প্রতিষ্ঠান", String(row[3])],
    ["ইমেইল", email],
    ["মোবাইল", String(row[5])],
    ["শ্রেণি", String(row[6]) + " (" + String(row[7]) + ")"],
    ["লিঙ্গ", String(row[8])],
    ["জন্ম তারিখ", String(dob)],
    ["ঠিকানা", String(row[12]) + ", " + String(row[11]) + ", " + String(row[10])]
  ];

  var subject = "রেজিস্ট্রেশন সফল হয়েছে - " + MAIL_SITE_NAME + " (" + candidateId + ")";

  // ---------- সাধারণ লেখার ইমেইল (HTML না দেখালে এটা দেখাবে) ----------
  var text = "আসসালামু আলাইকুম " + name + ",\n\n";
  text = text + MAIL_SITE_NAME + "-এ আপনার রেজিস্ট্রেশন সফলভাবে সম্পন্ন হয়েছে।\n";
  text = text + "আপনার দেওয়া তথ্য:\n\n";

  for (var i = 0; i < items.length; i++) {
    text = text + items[i][0] + ": " + items[i][1] + "\n";
  }

  text = text + "\nলগইন করতে আপনার মোবাইল নম্বর, ইমেইল অথবা ক্যান্ডিডেট আইডি এবং রেজিস্ট্রেশনের সময় দেওয়া পাসওয়ার্ড ব্যবহার করুন।\n";
  text = text + "নিরাপত্তার কারণে পাসওয়ার্ড এই ইমেইলে দেওয়া হয়নি। ক্যান্ডিডেট আইডিটি সংরক্ষণ করে রাখুন।\n";

  if (MAIL_SITE_URL !== "") {
    text = text + "\nওয়েবসাইট: " + MAIL_SITE_URL + "\n";
  }

  text = text + "\nআপনি এই রেজিস্ট্রেশন না করে থাকলে এই ইমেইল উপেক্ষা করুন।\n\n" + MAIL_SITE_NAME;

  // ---------- সুন্দর (HTML) ইমেইল ----------
  var rowsHtml = "";

  for (var j = 0; j < items.length; j++) {
    var isId = (j === 0);
    var valueStyle = isId ? "font-weight:700;color:#23805a;font-size:17px;" : "";

    rowsHtml = rowsHtml +
      '<tr>' +
      '<td style="padding:9px 12px;border-bottom:1px solid #d6e6db;color:#5f7a6d;width:38%;vertical-align:top;">' + mailEscape(items[j][0]) + '</td>' +
      '<td style="padding:9px 12px;border-bottom:1px solid #d6e6db;' + valueStyle + '">' + mailEscape(items[j][1]) + '</td>' +
      '</tr>';
  }

  var linkHtml = "";
  if (MAIL_SITE_URL !== "") {
    linkHtml = '<p style="margin:18px 0 0;"><a href="' + mailEscape(MAIL_SITE_URL) + '" style="display:inline-block;background:#23805a;color:#ffffff;text-decoration:none;padding:10px 22px;border-radius:8px;font-weight:600;">ওয়েবসাইটে যান</a></p>';
  }

  var html =
    '<div style="background:#f3f8f4;padding:20px 10px;font-family:Arial,Helvetica,sans-serif;">' +
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d6e6db;border-radius:14px;overflow:hidden;">' +
    '<div style="background:#e0f1e7;padding:18px 20px;border-bottom:1px solid #d6e6db;">' +
    '<div style="font-size:18px;font-weight:700;color:#23805a;">' + mailEscape(MAIL_SITE_NAME) + '</div>' +
    '</div>' +
    '<div style="padding:20px;color:#1e3a2f;font-size:15px;line-height:1.7;">' +
    '<p style="margin:0 0 10px;">আসসালামু আলাইকুম <strong>' + mailEscape(name) + '</strong>,</p>' +
    '<p style="margin:0 0 14px;">আপনার রেজিস্ট্রেশন সফলভাবে সম্পন্ন হয়েছে। আপনার দেওয়া তথ্য নিচে দেওয়া হলো:</p>' +
    '<table style="width:100%;border-collapse:collapse;background:#f6faf7;border:1px solid #d6e6db;font-size:14px;">' + rowsHtml + '</table>' +
    '<p style="margin:16px 0 0;background:#fdf1d6;color:#7a5410;padding:10px 12px;border-radius:8px;font-size:13px;">' +
    'লগইন করতে মোবাইল নম্বর, ইমেইল অথবা ক্যান্ডিডেট আইডি এবং আপনার পাসওয়ার্ড ব্যবহার করুন। নিরাপত্তার কারণে পাসওয়ার্ড এই ইমেইলে দেওয়া হয়নি। ক্যান্ডিডেট আইডিটি সংরক্ষণ করে রাখুন।</p>' +
    linkHtml +
    '<p style="margin:18px 0 0;color:#5f7a6d;font-size:12px;">আপনি এই রেজিস্ট্রেশন না করে থাকলে এই ইমেইল উপেক্ষা করুন।</p>' +
    '</div></div></div>';

  var options = {
    to: email,
    subject: subject,
    body: text,
    htmlBody: html,
    name: MAIL_SITE_NAME
  };

  if (MAIL_ADMIN_COPY !== "") {
    options.bcc = MAIL_ADMIN_COPY;
  }

  MailApp.sendEmail(options);
}

// =========================================================
// সাহায্যকারী ফাংশনগুলো
// =========================================================

// রেজিস্ট্রেশনের শিট খুঁজে নেওয়া (না থাকলে null)
function mailGetSheet() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MAIL_SHEET_NAME);
}

// ১৫ নম্বর কলামে হেডার বসানো (দরকার হলে কলামও বাড়ানো)
function mailEnsureStatusColumn(sheet) {
  if (sheet.getMaxColumns() < MAIL_STATUS_COL) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), MAIL_STATUS_COL - sheet.getMaxColumns());
  }

  if (sheet.getLastRow() >= 1 && String(sheet.getRange(1, MAIL_STATUS_COL).getValue()) === "") {
    sheet.getRange(1, MAIL_STATUS_COL).setValue("Email Sent");
    sheet.getRange(1, MAIL_STATUS_COL).setFontWeight("bold");
  }
}

// এই অবস্থায় থাকলে মেইল পাঠানো বাকি আছে
function mailIsPending(status) {
  return status === "" || status.indexOf("Retry:") === 0;
}

// মেইল না গেলে পরের অবস্থা কী হবে (Retry:1, Retry:2, তারপর Failed)
function mailNextFailStatus(oldStatus, error) {
  var tries = 0;

  if (oldStatus.indexOf("Retry:") === 0) {
    tries = Number(oldStatus.split(":")[1]) || 0;
  }

  tries = tries + 1;

  if (tries >= MAIL_MAX_RETRY) {
    return "Failed: " + String(error.message || error).slice(0, 80);
  }

  return "Retry:" + tries;
}

// ইমেইলের ভিতরে ব্যবহারকারীর লেখা নিরাপদে বসানোর জন্য
// (কেউ নামের জায়গায় HTML লিখলে সেটা ইমেইলে চলবে না)
function mailEscape(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// এই কাজের ট্রিগারগুলো মুছে ফেলা
function mailDeleteTriggers() {
  var triggers = ScriptApp.getProjectTriggers();

  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "sendPendingEmails") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}
