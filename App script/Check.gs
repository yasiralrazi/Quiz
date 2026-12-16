/* =========================================================
   Check.gs - সমস্যা কোথায় সেটা খুঁজে বের করার পরীক্ষা

   ব্যবহার:
   ১. নিচের CHECK_ID তে একজন রেজিস্টার্ড ব্যক্তির মোবাইল বা ইমেইল লিখুন (নিজেরটাই দিন)
   ২. Apps Script এ উপরের ফাংশন তালিকা থেকে checkSystem বেছে ▶ Run চাপুন
      (প্রথমবার Authorize চাইলে দিন)
   ৩. নিচে "Execution log" এ ✅ ও ❌ দেখে নিন, ❌ এর পাশের লেখাটাই সমাধান
   ========================================================= */

var CHECK_ID = "";   // যেমন "01712345678" বা "name@gmail.com"

function checkSystem() {
  var lines = [];

  // ১. Code.gs এ নতুন কোড বসানো আছে কিনা
  if (typeof doPost !== "function" || typeof requestReset !== "function" || typeof resetPassword !== "function") {
    lines.push("❌ Code.gs এ নতুন কোড নেই (রিসেটের ফাংশন পাওয়া যায়নি)। নতুন Code.gs পুরোটা পেস্ট করে Save করুন।");
  } else {
    lines.push("✅ Code.gs এ রিসেটের কোড আছে");
  }

  // ২. রেজিস্ট্রেশনের শিট
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Registrations");

  if (!sheet) {
    lines.push("❌ Registrations ট্যাব নেই। এই স্ক্রিপ্ট কি আপনার Google Sheet থেকেই (Extensions > Apps Script) খোলা হয়েছে?");
  } else {
    lines.push("✅ Registrations ট্যাব আছে, রেজিস্ট্রেশন সংখ্যা: " + Math.max(sheet.getLastRow() - 1, 0));
  }

  // ৩. ইমেইল পাঠানোর অনুমতি ও দিনের সীমা
  try {
    var quota = MailApp.getRemainingDailyQuota();

    if (quota < 2) {
      lines.push("❌ আজকের ইমেইল পাঠানোর সীমা শেষ (বাকি: " + quota + ")। আগামীকাল আবার চেষ্টা করুন।");
    } else {
      lines.push("✅ ইমেইল পাঠানোর অনুমতি আছে, আজ বাকি: " + quota + "টি");
    }
  } catch (error) {
    lines.push("❌ ইমেইল পাঠানোর অনুমতি নেই। Run চাপলে যে Authorize এর পর্দা আসে সেটা সম্পূর্ণ করুন। কারণ: " + error.message);
  }

  // ৪. নিজের ইমেইলে একটা পরীক্ষা মেইল
  try {
    var myEmail = Session.getEffectiveUser().getEmail();
    MailApp.sendEmail(myEmail, "পরীক্ষা মেইল", "এই মেইল এসেছে মানে আপনার Apps Script থেকে ইমেইল পাঠানো ঠিক আছে।");
    lines.push("✅ " + myEmail + " এ পরীক্ষা মেইল পাঠানো হয়েছে (ইনবক্স বা স্প্যাম দেখুন)");
  } catch (error) {
    lines.push("❌ পরীক্ষা মেইল পাঠানো যায়নি: " + error.message);
  }

  // ৫. আপনার দেওয়া আইডি দিয়ে ব্যবহারকারী খুঁজে পাওয়া যায় কিনা
  if (CHECK_ID === "") {
    lines.push("ℹ️ CHECK_ID ফাঁকা, তাই ব্যবহারকারী খোঁজার পরীক্ষা বাদ। ফাইলের উপরে CHECK_ID তে মোবাইল/ইমেইল লিখে আবার Run করুন।");
  } else if (sheet && typeof findUser === "function") {
    var user = findUser(sheet, CHECK_ID);

    if (!user) {
      lines.push("❌ \"" + CHECK_ID + "\" দিয়ে কাউকে পাওয়া গেল না। রেজিস্ট্রেশনে যে মোবাইল/ইমেইল দিয়েছিলেন হুবহু সেটা লিখুন।");
    } else {
      lines.push("✅ ব্যবহারকারী পাওয়া গেছে। রিসেট কোড যাবে এই ইমেইলে: " + user.values[4]);
    }
  }

  lines.push("");
  lines.push("শেষ ধাপ (এটা এখানে ধরা পড়ে না): Deploy > Manage deployments > ✏ Edit > Version: New version > Deploy করেছেন কিনা,");
  lines.push("আর Who has access: Anyone আছে কিনা মিলিয়ে নিন।");

  Logger.log(lines.join("\n"));
}
