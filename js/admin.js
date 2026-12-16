/* =========================================================
   admin.js - অ্যাডমিন প্যানেলের জাভাস্ক্রিপ্ট (সহজ ভাষায় লেখা)

   সার্ভারের সাথে যোগাযোগের callServer ফাংশনটা config.js এ আছে।
   গুরুত্বপূর্ণ নিয়ম: প্রতিযোগীর দেওয়া লেখা (নাম, প্রতিষ্ঠান ইত্যাদি) পেজে
   বসানোর সময় সবসময় textContent ব্যবহার করা হয়েছে, innerHTML নয়।
   নইলে কেউ নামের জায়গায় কোড লিখে অ্যাডমিনকে বিপদে ফেলতে পারত।
   ========================================================= */

// ---------- ১. এলিমেন্ট খুঁজে নেওয়া ----------

var loginView = document.getElementById("loginView");
var appView = document.getElementById("appView");
var adminRight = document.getElementById("adminRight");

var adminLoginForm = document.getElementById("adminLoginForm");
var adUser = document.getElementById("adUser");
var adPass = document.getElementById("adPass");
var adAlert = document.getElementById("adAlert");
var adLoginBtn = document.getElementById("adLoginBtn");

var modal = document.getElementById("modal");
var modalAlert = document.getElementById("modalAlert");
var viewBox = document.getElementById("viewBox");
var editBox = document.getElementById("editBox");
var pwBox = document.getElementById("pwBox");

// ---------- ২. কিছু ভেরিয়েবল ----------

var currentPage = 1;        // তালিকার এখন কত নম্বর পাতা
var totalPages = 1;
var currentPerson = null;   // পপআপে এখন যার তথ্য খোলা আছে
var mailSystemOn = false;   // Mail.gs চালু আছে কিনা (ওভারভিউ থেকে জানা যায়)
var searchTimer = null;     // খোঁজার সময় একটু অপেক্ষার জন্য
var myRole = "";            // এই অ্যাডমিনের ভূমিকা: owner বা admin
var myUsername = "";

var divisions = ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"];
var classNames = ["Class 3", "Class 4", "Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"];

var mailLabels = {
  sent: "পাঠানো হয়েছে",
  pending: "অপেক্ষমাণ",
  failed: "ব্যর্থ",
  skipped: "বাদ"
};

// ---------- ৩. ছোট সাহায্যকারী ফাংশন ----------

function get(id) {
  return document.getElementById(id);
}

// নতুন এলিমেন্ট বানানো (লেখা textContent দিয়ে বসে, তাই নিরাপদ)
function makeEl(tag, text, className) {
  var element = document.createElement(tag);

  if (text !== undefined && text !== null) {
    element.textContent = text;
  }
  if (className) {
    element.className = className;
  }

  return element;
}

// কোনো বক্সের ভিতরের সব মুছে ফেলা
function clearBox(box) {
  while (box.firstChild) {
    box.removeChild(box.firstChild);
  }
}

// ইংরেজি সংখ্যাকে বাংলা সংখ্যায় (শুধু দেখানোর জন্য)
function bn(number) {
  var digits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(number).replace(/[0-9]/g, function (d) {
    return digits[d];
  });
}

function showToast(message) {
  var toast = get("toast");
  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(function () {
    toast.classList.remove("show");
  }, 2600);
}

// বার্তা বক্স দেখানো (success true হলে সবুজ)
function showAlert(box, message, success) {
  box.textContent = message;
  box.classList.add("show");

  if (success) {
    box.classList.add("okk");
  } else {
    box.classList.remove("okk");
  }
}

function hideAlert(box) {
  box.classList.remove("show");
}

// ---------- ৪. লগইন টোকেন (শুধু এই ট্যাব খোলা থাকা পর্যন্ত) ----------

function getAdminToken() {
  return sessionStorage.getItem("adminToken") || "";
}

function setAdminToken(token) {
  sessionStorage.setItem("adminToken", token);
}

function clearAdminToken() {
  sessionStorage.removeItem("adminToken");
}

// ---------- ৫. সার্ভারে অ্যাডমিনের অনুরোধ পাঠানো ----------
// টোকেন নিজে থেকে জুড়ে যায়। সেশন শেষ হলে লগইন পেজে ফিরিয়ে দেয়।

function adminCall(data, onDone, onFail) {
  data.token = getAdminToken();

  callServer(
    data,

    function (result) {
      if (!result.success && result.code === "AUTH") {
        goToLogin("সেশন শেষ হয়েছে, আবার লগইন করুন।");
        return;
      }
      onDone(result);
    },

    function (message) {
      showToast(message);
      if (onFail) {
        onFail(message);
      }
    }
  );
}

// ---------- ৬. লগইন ও লগআউট ----------

function showApp() {
  loginView.hidden = true;
  appView.hidden = false;
  adminRight.hidden = false;
}

function goToLogin(message) {
  clearAdminToken();
  appView.hidden = true;
  adminRight.hidden = true;
  loginView.hidden = false;
  closeModal();

  if (message) {
    showAlert(adAlert, message, false);
  }
}

get("adEye").addEventListener("click", function () {
  var icon = get("adEye").querySelector("i");

  if (adPass.type === "password") {
    adPass.type = "text";
    icon.className = "fa-solid fa-eye-slash";
  } else {
    adPass.type = "password";
    icon.className = "fa-solid fa-eye";
  }
});

adminLoginForm.addEventListener("submit", function (event) {
  event.preventDefault();
  hideAlert(adAlert);

  if (adUser.value.trim() === "" || adPass.value === "") {
    showAlert(adAlert, "ইউজারনেম ও পাসওয়ার্ড দিন।", false);
    return;
  }

  adLoginBtn.disabled = true;
  adLoginBtn.textContent = "অপেক্ষা করুন…";

  callServer(
    { action: "adminLogin", username: adUser.value.trim(), password: adPass.value },

    function (result) {
      adLoginBtn.disabled = false;
      adLoginBtn.textContent = "লগইন";

      if (result.success) {
        setAdminToken(result.token);
        adPass.value = "";
        showApp();
        loadMe();
        openTab("overview");
      } else {
        showAlert(adAlert, result.message, false);
      }
    },

    function (message) {
      adLoginBtn.disabled = false;
      adLoginBtn.textContent = "লগইন";
      showAlert(adAlert, message, false);
    }
  );
});

get("logoutBtn").addEventListener("click", function () {
  // সার্ভারকে জানিয়ে, তারপর এখানকার টোকেন মুছে ফেলা
  adminCall(
    { action: "adminLogout" },
    function () {
      goToLogin("");
    },
    function () {
      goToLogin("");
    }
  );
});

// ---------- ৭. ট্যাব বদল ----------

function openTab(name) {
  var buttons = document.querySelectorAll(".tab-btn");
  for (var i = 0; i < buttons.length; i++) {
    if (buttons[i].dataset.tab === name) {
      buttons[i].classList.add("on");
    } else {
      buttons[i].classList.remove("on");
    }
  }

  var names = ["overview", "people", "mail", "admins", "settings"];
  for (var j = 0; j < names.length; j++) {
    get("tab-" + names[j]).hidden = (names[j] !== name);
  }

  // ট্যাব খোলার সময় তার তথ্য সার্ভার থেকে আনা
  if (name === "overview") {
    loadOverview();
  } else if (name === "people") {
    loadPeople(1);
  } else if (name === "mail") {
    refreshRecipients();
  } else if (name === "admins") {
    loadAdmins();
  } else if (name === "settings") {
    loadSettings();
    loadActivity();
  }
}

var tabButtons = document.querySelectorAll(".tab-btn");
for (var t = 0; t < tabButtons.length; t++) {
  tabButtons[t].addEventListener("click", function () {
    openTab(this.dataset.tab);
  });
}

// ---------- ৮. ওভারভিউ ----------

// একটা পরিসংখ্যান কার্ড বানানো
function makeStat(icon, number, label, gold) {
  var card = makeEl("div", null, gold ? "stat gold" : "stat");

  var ic = makeEl("div", null, "ic");
  ic.appendChild(makeEl("i", null, icon));

  var info = makeEl("div");
  info.appendChild(makeEl("div", number, "num"));
  info.appendChild(makeEl("div", label, "lbl"));

  card.appendChild(ic);
  card.appendChild(info);
  return card;
}

// আনুভূমিক বার চার্ট আঁকা (list = [{label, value}, ...])
function drawBars(boxId, list, goldColor) {
  var box = get(boxId);
  clearBox(box);

  var total = 0;
  var max = 0;
  for (var i = 0; i < list.length; i++) {
    total = total + list[i].value;
    if (list[i].value > max) {
      max = list[i].value;
    }
  }

  if (total === 0) {
    box.appendChild(makeEl("p", "এখনো কোনো তথ্য নেই।", "empty"));
    return;
  }

  for (var j = 0; j < list.length; j++) {
    var item = list[j];
    var percent = Math.round((item.value / total) * 100);
    var width = Math.round((item.value / max) * 100);

    var row = makeEl("div", null, "bar-row");
    row.appendChild(makeEl("div", item.label, "bar-label"));

    var track = makeEl("div", null, "bar-track");
    var fill = makeEl("div", null, goldColor ? "bar-fill gold" : "bar-fill");
    track.appendChild(fill);
    row.appendChild(track);

    row.appendChild(makeEl("div", bn(item.value) + " (" + bn(percent) + "%)", "bar-value"));
    box.appendChild(row);

    // একটু পরে চওড়া করলে বারটা বাড়ার অ্যানিমেশন দেখা যায়
    setBarWidth(fill, width);
  }
}

function setBarWidth(fill, width) {
  setTimeout(function () {
    fill.style.width = width + "%";
  }, 30);
}

// শেষ ৭ দিনের কলাম চার্ট
function drawDaily(list) {
  var box = get("dailyChart");
  clearBox(box);

  var max = 1;
  for (var i = 0; i < list.length; i++) {
    if (list[i].value > max) {
      max = list[i].value;
    }
  }

  for (var j = 0; j < list.length; j++) {
    var isToday = (j === list.length - 1);
    var day = makeEl("div", null, isToday ? "day today" : "day");

    day.appendChild(makeEl("div", bn(list[j].value), "v"));

    var col = makeEl("div", null, "col");
    var height = Math.round((list[j].value / max) * 120);
    col.style.height = height + "px";
    day.appendChild(col);

    // তারিখ "2026-12-14" থেকে শুধু "12-14"
    day.appendChild(makeEl("div", bn(list[j].label.slice(5)), "d"));
    box.appendChild(day);
  }
}

function loadOverview() {
  adminCall({ action: "adminStats" }, function (result) {
    if (!result.success) {
      showToast(result.message);
      return;
    }

    var s = result.stats;
    mailSystemOn = s.mailSystemOn;
    applyMailVisibility();

    // উপরের কার্ডগুলো
    var cards = get("statCards");
    clearBox(cards);
    cards.appendChild(makeStat("fa-solid fa-users", bn(s.total), "মোট রেজিস্ট্রেশন", false));
    cards.appendChild(makeStat("fa-solid fa-user-plus", bn(s.today), "আজকের রেজিস্ট্রেশন", true));

    if (s.mailSystemOn) {
      cards.appendChild(makeStat("fa-regular fa-envelope", bn(s.mail.sent), "মেইল পাঠানো হয়েছে", false));
      cards.appendChild(makeStat("fa-solid fa-hourglass-half", bn(s.mail.pending + s.mail.failed), "মেইল বাকি/ব্যর্থ", true));
    } else {
      cards.appendChild(makeStat("fa-regular fa-envelope", "বন্ধ", "মেইল সিস্টেম চালু নেই", true));
    }

    drawDaily(s.last7);
    drawBars("categoryBars", s.category, false);
    drawBars("genderBars", s.gender, true);
    drawBars("classBars", s.classes, false);
    drawBars("divisionBars", s.division, true);
    drawBars("instBars", s.topInstitutes, false);

    // মেইলের কার্ড (শুধু মেইল সিস্টেম চালু থাকলে)
    get("mailCard").hidden = !s.mailSystemOn;
    if (s.mailSystemOn) {
      drawBars("mailBars", [
        { label: mailLabels.sent, value: s.mail.sent },
        { label: mailLabels.pending, value: s.mail.pending },
        { label: mailLabels.failed, value: s.mail.failed },
        { label: mailLabels.skipped, value: s.mail.skipped }
      ], false);
    }
  });
}

// মেইল সিস্টেম না থাকলে ফিল্টারে মেইলের অপশন লুকানো
function applyMailVisibility() {
  get("fMailBox").hidden = !mailSystemOn;
}

// ---------- ৯. প্রতিযোগীদের তালিকা ----------

// ফিল্টারের ড্রপডাউনগুলো ভরা (পেজ খোলার সময় একবার)
(function fillFilterOptions() {
  var classBox = get("fClass");
  var editClass = get("eCls");

  for (var i = 0; i < classNames.length; i++) {
    classBox.add(new Option(classNames[i], classNames[i]));
    editClass.add(new Option(classNames[i], classNames[i]));
  }

  var divBox = get("fDivision");
  for (var j = 0; j < divisions.length; j++) {
    divBox.add(new Option(divisions[j], divisions[j]));
  }
})();

// ফিল্টার থেকে সার্ভারে পাঠানোর তথ্য বানানো
function getFilters() {
  return {
    search: get("fSearch").value.trim(),
    category: get("fCategory").value,
    cls: get("fClass").value,
    gender: get("fGender").value,
    division: get("fDivision").value,
    mail: mailSystemOn ? get("fMail").value : "",
    sort: get("fSort").value
  };
}

function loadPeople(page) {
  var request = getFilters();
  request.action = "adminList";
  request.page = page;
  request.pageSize = 10;

  get("peopleCount").textContent = "লোড হচ্ছে…";

  adminCall(request, function (result) {
    if (!result.success) {
      showToast(result.message);
      return;
    }

    currentPage = result.page;
    totalPages = Math.max(Math.ceil(result.total / result.pageSize), 1);

    drawPeopleRows(result.rows);

    get("peopleCount").textContent = "মোট " + bn(result.total) + " জন";
    get("pageInfo").textContent = "পাতা " + bn(currentPage) + " / " + bn(totalPages);
    get("prevBtn").disabled = (currentPage <= 1);
    get("nextBtn").disabled = (currentPage >= totalPages);
  });
}

function drawPeopleRows(rows) {
  var body = get("peopleBody");
  clearBox(body);

  if (rows.length === 0) {
    var emptyRow = makeEl("tr");
    var emptyCell = makeEl("td", "কোনো প্রতিযোগী পাওয়া যায়নি।");
    emptyCell.colSpan = 15;
    emptyRow.appendChild(emptyCell);
    body.appendChild(emptyRow);
    return;
  }

  for (var i = 0; i < rows.length; i++) {
    body.appendChild(makePersonRow(rows[i]));
  }
}

function makePersonRow(p) {
  var tr = makeEl("tr");

  tr.appendChild(makeEl("td", p.candidateId, "id"));
  tr.appendChild(makeEl("td", p.name));
  tr.appendChild(makeEl("td", p.inst));
  tr.appendChild(makeEl("td", p.cls));
  tr.appendChild(makeEl("td", p.mobile));
  tr.appendChild(makeEl("td", p.division));
  tr.appendChild(makeEl("td", p.createdAt.slice(0, 10)));

  // মেইলের অবস্থা
  var mailCell = makeEl("td");
  if (mailSystemOn) {
    mailCell.appendChild(makeEl("span", mailLabels[p.mailState], "pill " + p.mailState));
  } else {
    mailCell.textContent = "—";
  }
  tr.appendChild(mailCell);

  // বাড়তি তথ্যের ঘর ("সব তথ্য দেখান" টিক দিলে দেখা যায়)
  tr.appendChild(makeEl("td", p.email, "extra"));
  tr.appendChild(makeEl("td", p.category, "extra"));
  tr.appendChild(makeEl("td", p.gender, "extra"));
  tr.appendChild(makeEl("td", p.dob, "extra"));
  tr.appendChild(makeEl("td", p.district, "extra"));
  tr.appendChild(makeEl("td", p.upazila, "extra"));

  // "দেখুন" বাটন
  var actionCell = makeEl("td");
  var viewBtn = makeEl("button", "দেখুন", "btn btn-outline btn-small");
  viewBtn.type = "button";
  viewBtn.dataset.id = p.candidateId;
  viewBtn.addEventListener("click", function () {
    openDetail(this.dataset.id);
  });
  actionCell.appendChild(viewBtn);
  tr.appendChild(actionCell);

  return tr;
}

// ফিল্টার বদলালে ১ম পাতা থেকে আবার তালিকা আনা
function refilter() {
  loadPeople(1);
}

get("fSearch").addEventListener("input", function () {
  // টাইপ থামার ০.৪ সেকেন্ড পর খুঁজবে (প্রতি অক্ষরে সার্ভারে যাবে না)
  clearTimeout(searchTimer);
  searchTimer = setTimeout(refilter, 400);
});

var filterIds = ["fCategory", "fClass", "fGender", "fDivision", "fMail", "fSort"];
for (var f = 0; f < filterIds.length; f++) {
  get(filterIds[f]).addEventListener("change", refilter);
}

get("clearBtn").addEventListener("click", function () {
  get("fSearch").value = "";
  for (var i = 0; i < filterIds.length; i++) {
    if (filterIds[i] !== "fSort") {
      get(filterIds[i]).value = "";
    }
  }
  refilter();
});

get("refreshBtn").addEventListener("click", function () {
  loadPeople(currentPage);
});

get("prevBtn").addEventListener("click", function () {
  if (currentPage > 1) {
    loadPeople(currentPage - 1);
  }
});

get("nextBtn").addEventListener("click", function () {
  if (currentPage < totalPages) {
    loadPeople(currentPage + 1);
  }
});

// ---------- ১০. CSV ডাউনলোড ----------

// CSV এর একটা ঘর নিরাপদ করা
function csvCell(value, isPhone) {
  var text = String(value === undefined || value === null ? "" : value);

  if (isPhone && /^[0-9]+$/.test(text)) {
    // Excel এ শুরুর 0 যেন মুছে না যায়
    return '="' + text + '"';
  }

  // Excel এ = + - @ দিয়ে শুরু হলে সেটা সূত্র (formula) হিসেবে চলে যেতে পারে, তাই আটকানো
  if (/^[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }

  return '"' + text.replace(/"/g, '""') + '"';
}

get("exportBtn").addEventListener("click", function () {
  var request = getFilters();
  request.action = "adminList";
  request.all = true;

  var button = get("exportBtn");
  button.disabled = true;

  adminCall(
    request,

    function (result) {
      button.disabled = false;

      if (!result.success) {
        showToast(result.message);
        return;
      }

      var lines = [];
      lines.push(["ID", "Name", "Institute", "Email", "Mobile", "Class", "Category", "Gender", "Date of Birth", "Division", "District", "Upazila", "Registered At", "Email Status"].join(","));

      for (var i = 0; i < result.rows.length; i++) {
        var p = result.rows[i];
        lines.push([
          csvCell(p.candidateId), csvCell(p.name), csvCell(p.inst), csvCell(p.email),
          csvCell(p.mobile, true), csvCell(p.cls), csvCell(p.category), csvCell(p.gender),
          csvCell(p.dob), csvCell(p.division), csvCell(p.district), csvCell(p.upazila),
          csvCell(p.createdAt), csvCell(p.emailStatus)
        ].join(","));
      }

      // শুরুতে \uFEFF দিলে Excel এ বাংলা ঠিকমতো দেখায়
      var blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      var link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "participants-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      showToast(bn(result.rows.length) + " জনের তথ্য ডাউনলোড হচ্ছে");
    },

    function () {
      button.disabled = false;
    }
  );
});

// ---------- ১১. প্রতিযোগীর পপআপ ----------

function showBox(name) {
  viewBox.hidden = (name !== "view");
  editBox.hidden = (name !== "edit");
  pwBox.hidden = (name !== "pw");
  hideAlert(modalAlert);
}

function closeModal() {
  modal.hidden = true;
  currentPerson = null;
}

get("modalClose").addEventListener("click", closeModal);

// পপআপের বাইরে (কালচে অংশে) ক্লিক করলেও বন্ধ হবে
modal.addEventListener("click", function (event) {
  if (event.target === modal) {
    closeModal();
  }
});

document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && !modal.hidden) {
    closeModal();
  }
});

function openDetail(candidateId) {
  adminCall({ action: "adminGet", candidateId: candidateId }, function (result) {
    if (!result.success) {
      showToast(result.message);
      return;
    }

    currentPerson = result.person;
    fillDetail(currentPerson);
    showBox("view");
    modal.hidden = false;
  });
}

function fillDetail(p) {
  get("modalTitle").textContent = p.name + " (" + p.candidateId + ")";

  var rows = [
    ["ক্যান্ডিডেট আইডি", p.candidateId],
    ["নাম", p.name],
    ["প্রতিষ্ঠান", p.inst],
    ["শ্রেণি", p.cls + " (" + p.category + ")"],
    ["লিঙ্গ", p.gender],
    ["জন্ম তারিখ", p.dob],
    ["ইমেইল", p.email],
    ["মোবাইল", p.mobile],
    ["ঠিকানা", p.upazila + ", " + p.district + ", " + p.division],
    ["রেজিস্ট্রেশনের সময়", p.createdAt]
  ];

  if (mailSystemOn) {
    rows.push(["ওয়েলকাম মেইল", mailLabels[p.mailState] + (p.emailStatus ? " (" + p.emailStatus + ")" : "")]);
  }

  var list = get("detailList");
  clearBox(list);

  // এই ঘরগুলোর পাশে "কপি" বাটন থাকবে
  var copyable = ["ক্যান্ডিডেট আইডি", "ইমেইল", "মোবাইল"];

  for (var i = 0; i < rows.length; i++) {
    list.appendChild(makeEl("dt", rows[i][0]));

    var dd = makeEl("dd");
    dd.appendChild(makeEl("span", rows[i][1]));

    if (copyable.indexOf(rows[i][0]) !== -1) {
      var copyBtn = makeEl("button", "কপি", "copy-btn");
      copyBtn.type = "button";
      copyBtn.dataset.text = rows[i][1];
      copyBtn.addEventListener("click", function () {
        copyText(this.dataset.text);
      });
      dd.appendChild(copyBtn);
    }

    list.appendChild(dd);
  }

  get("resendBtn").hidden = !mailSystemOn;
}

// ---------- সম্পাদনা ----------

get("editBtn").addEventListener("click", function () {
  var p = currentPerson;

  get("eName").value = p.name;
  get("eInst").value = p.inst;
  get("eEmail").value = p.email;
  get("eMobile").value = p.mobile;
  get("eCls").value = p.cls;
  get("eGender").value = p.gender;
  get("eDob").value = p.dob;
  get("eDivision").value = p.division;
  get("eDistrict").value = p.district;
  get("eUpazila").value = p.upazila;

  showBox("edit");
});

get("cancelEditBtn").addEventListener("click", function () {
  showBox("view");
});

get("eMobile").addEventListener("input", function () {
  get("eMobile").value = get("eMobile").value.replace(/[^0-9]/g, "").slice(0, 11);
});

editBox.addEventListener("submit", function (event) {
  event.preventDefault();

  var saveBtn = get("saveEditBtn");
  saveBtn.disabled = true;

  adminCall(
    {
      action: "adminUpdate",
      candidateId: currentPerson.candidateId,
      fields: {
        name: get("eName").value,
        inst: get("eInst").value,
        email: get("eEmail").value,
        mobile: get("eMobile").value,
        cls: get("eCls").value,
        gender: get("eGender").value,
        dob: get("eDob").value,
        division: get("eDivision").value,
        district: get("eDistrict").value,
        upazila: get("eUpazila").value
      }
    },

    function (result) {
      saveBtn.disabled = false;

      if (result.success) {
        showToast("তথ্য সেভ হয়েছে");
        loadPeople(currentPage);
        openDetail(currentPerson.candidateId); // নতুন তথ্য আবার এনে দেখানো
      } else {
        showAlert(modalAlert, result.message, false);
      }
    },

    function () {
      saveBtn.disabled = false;
    }
  );
});

// ---------- পাসওয়ার্ড রিসেট ----------

// র‍্যান্ডম শক্তিশালী পাসওয়ার্ড বানানো (বড় হাতের, ছোট হাতের অক্ষর ও সংখ্যা থাকবেই)
function makePassword() {
  var upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  var lower = "abcdefghijkmnpqrstuvwxyz";
  var numbers = "23456789";
  var all = upper + lower + numbers;

  var randoms = new Uint32Array(12);
  window.crypto.getRandomValues(randoms);

  // প্রথম তিনটা নির্দিষ্ট ধরনের, যাতে নিয়ম মেনে চলে
  var password = upper[randoms[0] % upper.length] + lower[randoms[1] % lower.length] + numbers[randoms[2] % numbers.length];

  for (var i = 3; i < 12; i++) {
    password = password + all[randoms[i] % all.length];
  }

  return password;
}

get("pwBtn").addEventListener("click", function () {
  get("newPass").value = "";
  showBox("pw");
  get("newPass").focus();
});

get("cancelPwBtn").addEventListener("click", function () {
  showBox("view");
});

get("genPassBtn").addEventListener("click", function () {
  get("newPass").value = makePassword();
});

pwBox.addEventListener("submit", function (event) {
  event.preventDefault();

  var password = get("newPass").value;

  if (password === "") {
    showAlert(modalAlert, "নতুন পাসওয়ার্ড লিখুন বা \"তৈরি করুন\" চাপুন।", false);
    return;
  }

  var saveBtn = get("savePwBtn");
  saveBtn.disabled = true;

  adminCall(
    { action: "adminResetPassword", candidateId: currentPerson.candidateId, newPassword: password },

    function (result) {
      saveBtn.disabled = false;

      if (result.success) {
        showBox("view");
        showAlert(modalAlert, "পাসওয়ার্ড বদলানো হয়েছে। নতুন পাসওয়ার্ড: " + password + " (এখনই প্রতিযোগীকে জানিয়ে দিন, পরে আর দেখা যাবে না)", true);
        get("newPass").value = "";
      } else {
        showAlert(modalAlert, result.message, false);
      }
    },

    function () {
      saveBtn.disabled = false;
    }
  );
});

// ---------- মেইল আবার পাঠানো ----------

get("resendBtn").addEventListener("click", function () {
  adminCall(
    { action: "adminResendEmail", candidateId: currentPerson.candidateId },
    function (result) {
      if (result.success) {
        showAlert(modalAlert, "ঠিক আছে। ১ মিনিটের মধ্যে ওয়েলকাম মেইল আবার যাবে।", true);
        loadPeople(currentPage);
      } else {
        showAlert(modalAlert, result.message, false);
      }
    }
  );
});

// ---------- মুছে ফেলা ----------

get("deleteBtn").addEventListener("click", function () {
  var p = currentPerson;
  var sure = window.confirm(p.name + " (" + p.candidateId + ") কে চিরতরে মুছে ফেলবেন?\nএটা আর ফেরানো যাবে না।");

  if (!sure) {
    return;
  }

  adminCall({ action: "adminDelete", candidateId: p.candidateId }, function (result) {
    if (result.success) {
      closeModal();
      showToast("মুছে ফেলা হয়েছে");
      loadPeople(currentPage);
    } else {
      showAlert(modalAlert, result.message, false);
    }
  });
});

// ---------- ১২. সেটিংস ----------

function loadSettings() {
  hideAlert(get("settingsAlert"));

  adminCall({ action: "adminGetSettings" }, function (result) {
    if (!result.success) {
      showToast(result.message);
      return;
    }

    get("regOpen").checked = result.settings.registrationOpen;
    get("regDeadline").value = result.settings.deadline;
    get("regMessage").value = result.settings.closedMessage;
  });
}

get("settingsForm").addEventListener("submit", function (event) {
  event.preventDefault();

  var saveBtn = get("saveSettingsBtn");
  saveBtn.disabled = true;

  adminCall(
    {
      action: "adminSaveSettings",
      settings: {
        registrationOpen: get("regOpen").checked,
        deadline: get("regDeadline").value,
        closedMessage: get("regMessage").value
      }
    },

    function (result) {
      saveBtn.disabled = false;

      if (result.success) {
        var text = result.settings.registrationOpen ? "রেজিস্ট্রেশন এখন চালু আছে।" : "রেজিস্ট্রেশন এখন বন্ধ আছে।";
        showAlert(get("settingsAlert"), "সেভ হয়েছে। " + text, true);
        loadActivity();
      } else {
        showAlert(get("settingsAlert"), result.message, false);
      }
    },

    function () {
      saveBtn.disabled = false;
    }
  );
});

// ---------- ১৩. সাম্প্রতিক কাজের তালিকা ----------

function loadActivity() {
  adminCall({ action: "adminActivity" }, function (result) {
    var list = get("activityList");
    clearBox(list);

    if (!result.success || result.activity.length === 0) {
      var empty = makeEl("li", "এখনো কোনো কাজ নেই।");
      list.appendChild(empty);
      return;
    }

    for (var i = 0; i < result.activity.length; i++) {
      var a = result.activity[i];
      var item = makeEl("li");

      item.appendChild(makeEl("span", a.time, "time"));

      var text = a.action;
      if (a.target && a.target !== "-") {
        text = text + " — " + a.target;
      }
      if (a.details) {
        text = text + " (" + a.details + ")";
      }
      if (a.admin) {
        text = text + " — by " + a.admin;
      }
      item.appendChild(makeEl("span", text));

      list.appendChild(item);
    }
  });
}

get("refreshActivityBtn").addEventListener("click", loadActivity);


// ---------- ১৫. নিজের তথ্য ও অ্যাডমিন ব্যবস্থাপনা ----------

// এই অ্যাডমিনের নাম ও ভূমিকা আনা (মূল অ্যাডমিন হলে "অ্যাডমিন" ট্যাব দেখানো)
function loadMe() {
  adminCall({ action: "adminMe" }, function (result) {
    if (!result.success) {
      return;
    }

    myRole = result.me.role;
    myUsername = result.me.username;

    var roleText = (myRole === "owner") ? "মূল অ্যাডমিন" : "অ্যাডমিন";
    get("whoText").textContent = result.me.name + " (" + roleText + ")";
    get("tabAdminsBtn").hidden = (myRole !== "owner");
  });
}

function loadAdmins() {
  hideAlert(get("adminsAlert"));

  adminCall({ action: "adminListAdmins" }, function (result) {
    var body = get("adminsBody");
    clearBox(body);

    if (!result.success) {
      showAlert(get("adminsAlert"), result.message, false);
      return;
    }

    for (var i = 0; i < result.admins.length; i++) {
      body.appendChild(makeAdminRow(result.admins[i]));
    }
  });
}

function makeAdminRow(a) {
  var tr = makeEl("tr");

  tr.appendChild(makeEl("td", a.username, "id"));
  tr.appendChild(makeEl("td", a.name));
  tr.appendChild(makeEl("td", a.email || "—"));
  tr.appendChild(makeEl("td", a.role === "owner" ? "মূল অ্যাডমিন" : "অ্যাডমিন"));

  var statusCell = makeEl("td");
  statusCell.appendChild(makeEl("span", a.status === "active" ? "চালু" : "বন্ধ", a.status === "active" ? "pill sent" : "pill failed"));
  tr.appendChild(statusCell);

  tr.appendChild(makeEl("td", a.lastLogin || "—"));

  // বাটন: চালু/বন্ধ ও পাসওয়ার্ড রিসেট
  var actions = makeEl("td");

  var toggleBtn = makeEl("button", a.status === "active" ? "বন্ধ করুন" : "চালু করুন", "btn btn-outline btn-small");
  toggleBtn.type = "button";
  toggleBtn.dataset.user = a.username;
  toggleBtn.dataset.status = a.status;
  toggleBtn.addEventListener("click", function () {
    toggleAdmin(this.dataset.user, this.dataset.status);
  });
  actions.appendChild(toggleBtn);

  var resetBtn = makeEl("button", "পাসওয়ার্ড রিসেট", "btn btn-outline btn-small");
  resetBtn.type = "button";
  resetBtn.style.marginLeft = "6px";
  resetBtn.dataset.user = a.username;
  resetBtn.addEventListener("click", function () {
    resetAdminPassword(this.dataset.user);
  });
  actions.appendChild(resetBtn);

  tr.appendChild(actions);
  return tr;
}

function toggleAdmin(username, status) {
  var newStatus = (status === "active") ? "disabled" : "active";
  var question = (newStatus === "disabled") ? username + " কে বন্ধ করবেন? সে আর লগইন করতে পারবে না।" : username + " কে আবার চালু করবেন?";

  if (!window.confirm(question)) {
    return;
  }

  adminCall({ action: "adminSetAdminStatus", username: username, status: newStatus }, function (result) {
    if (result.success) {
      showToast("সম্পন্ন হয়েছে");
      loadAdmins();
    } else {
      showAlert(get("adminsAlert"), result.message, false);
    }
  });
}

// নতুন র‍্যান্ডম পাসওয়ার্ড তৈরি করে সেট করা, তারপর পর্দায় দেখানো (একবারই)
function resetAdminPassword(username) {
  if (!window.confirm(username + " এর জন্য নতুন পাসওয়ার্ড তৈরি হবে এবং তার আগের সব লগইন বাতিল হবে। এগোবেন?")) {
    return;
  }

  var password = makePassword();

  adminCall({ action: "adminResetAdminPassword", username: username, newPassword: password }, function (result) {
    if (result.success) {
      showAlert(get("adminsAlert"), username + " এর নতুন পাসওয়ার্ড: " + password + "  (এখনই তাকে জানিয়ে দিন, পরে আর দেখা যাবে না)", true);
    } else {
      showAlert(get("adminsAlert"), result.message, false);
    }
  });
}

get("aGenBtn").addEventListener("click", function () {
  get("aPass").value = makePassword();
});

get("addAdminForm").addEventListener("submit", function (event) {
  event.preventDefault();

  var button = get("addAdminBtn");
  button.disabled = true;

  adminCall(
    {
      action: "adminAddAdmin",
      username: get("aUser").value,
      name: get("aName").value,
      email: get("aEmail").value,
      role: get("aRole").value,
      password: get("aPass").value
    },

    function (result) {
      button.disabled = false;

      if (result.success) {
        showAlert(get("adminsAlert"), "অ্যাডমিন যোগ হয়েছে। পাসওয়ার্ড: " + get("aPass").value + "  (এখনই তাকে জানিয়ে দিন)", true);
        get("addAdminForm").reset();
        loadAdmins();
      } else {
        showAlert(get("adminsAlert"), result.message, false);
      }
    },

    function () {
      button.disabled = false;
    }
  );
});

// নিজের পাসওয়ার্ড বদলানো
get("myPwForm").addEventListener("submit", function (event) {
  event.preventDefault();

  var alertBox = get("myPwAlert");
  hideAlert(alertBox);

  if (get("newPw1").value !== get("newPw2").value) {
    showAlert(alertBox, "নতুন পাসওয়ার্ড দুইবার মিলছে না।", false);
    return;
  }

  var button = get("myPwBtn");
  button.disabled = true;

  adminCall(
    { action: "adminChangePassword", oldPassword: get("oldPw").value, newPassword: get("newPw1").value },

    function (result) {
      button.disabled = false;

      if (result.success) {
        // সব লগইন বাতিল হয়েছে, তাই আবার ঢুকতে হবে
        get("myPwForm").reset();
        goToLogin("পাসওয়ার্ড বদলানো হয়েছে। নতুন পাসওয়ার্ড দিয়ে আবার লগইন করুন।");
      } else {
        showAlert(alertBox, result.message, false);
      }
    },

    function () {
      button.disabled = false;
    }
  );
});


// ---------- ১৬. ইমেইল নিয়ন্ত্রণ ----------

var mailBusy = false;   // পাঠানো চলছে কিনা

// ড্রপডাউন ভরা (পেজ খোলার সময় একবার)
(function fillMailOptions() {
  for (var i = 0; i < classNames.length; i++) {
    get("mClass").add(new Option(classNames[i], classNames[i]));
  }
  for (var j = 0; j < divisions.length; j++) {
    get("mDivision").add(new Option(divisions[j], divisions[j]));
  }
})();

function getMailFilters() {
  return {
    category: get("mCategory").value,
    cls: get("mClass").value,
    gender: get("mGender").value,
    division: get("mDivision").value
  };
}

// কতজন পাবে, নমুনা নাম ও আজকের বাকি সীমা আনা
function refreshRecipients() {
  var box = get("recipientBox");
  box.textContent = "গণনা হচ্ছে…";

  var request = getMailFilters();
  request.action = "adminMailPreview";

  adminCall(request, function (result) {
    clearBox(box);

    if (!result.success) {
      box.textContent = result.message;
      return;
    }

    box.appendChild(makeEl("strong", bn(result.count) + " জন"));
    box.appendChild(makeEl("span", " ইমেইল পাবে। আজকের বাকি সীমা: " + bn(result.quota) + "টি।"));

    if (result.count > result.quota) {
      box.appendChild(makeEl("div", "সতর্কতা: প্রাপক সংখ্যা আজকের সীমার চেয়ে বেশি। সীমা শেষ হলে পাঠানো থেমে যাবে।", "warn-line"));
    }

    if (result.sample.length > 0) {
      box.appendChild(makeEl("div", "যেমন: " + result.sample.join(", "), "sample-line"));
    }

    get("mSendBtn").textContent = "";
    get("mSendBtn").appendChild(makeEl("i", null, "fa-solid fa-paper-plane"));
    get("mSendBtn").appendChild(document.createTextNode(" " + bn(result.count) + " জনকে পাঠান"));
    get("mSendBtn").disabled = (result.count === 0 || mailBusy);
  });
}

var mailFilterIds = ["mCategory", "mClass", "mGender", "mDivision"];
for (var mf = 0; mf < mailFilterIds.length; mf++) {
  get(mailFilterIds[mf]).addEventListener("change", refreshRecipients);
}

// লেখার অক্ষর গণনা
get("mBody").addEventListener("input", function () {
  get("bodyCount").textContent = bn(get("mBody").value.length) + " / " + bn(5000) + " অক্ষর";
});

// {{name}} ইত্যাদি বাটন: যেখানে কার্সর আছে সেখানে বসানো
var chipButtons = document.querySelectorAll(".chip");
for (var c = 0; c < chipButtons.length; c++) {
  chipButtons[c].addEventListener("click", function () {
    var box = get("mBody");
    var start = box.selectionStart;
    var end = box.selectionEnd;
    var text = this.dataset.ph;

    box.value = box.value.slice(0, start) + text + box.value.slice(end);
    box.focus();
    box.selectionStart = start + text.length;
    box.selectionEnd = start + text.length;
    box.dispatchEvent(new Event("input"));
  });
}

function setMailBusy(busy) {
  mailBusy = busy;
  get("mTestBtn").disabled = busy;
  get("mSendBtn").disabled = busy;
}

get("mTestBtn").addEventListener("click", function () {
  hideAlert(get("mailAlert"));
  setMailBusy(true);

  adminCall(
    { action: "adminMailTest", subject: get("mSubject").value, body: get("mBody").value },

    function (result) {
      setMailBusy(false);

      if (result.success) {
        showAlert(get("mailAlert"), "পরীক্ষামূলক মেইল পাঠানো হয়েছে: " + result.to + " (স্প্যাম ফোল্ডারও দেখুন)", true);
      } else {
        showAlert(get("mailAlert"), result.message, false);
      }
    },

    function () {
      setMailBusy(false);
    }
  );
});

get("mailForm").addEventListener("submit", function (event) {
  event.preventDefault();
  hideAlert(get("mailAlert"));

  if (get("mSubject").value.trim() === "" || get("mBody").value.trim() === "") {
    showAlert(get("mailAlert"), "বিষয় ও লেখা দুটোই লিখুন।", false);
    return;
  }

  // কতজনকে যাবে সেটা আবার দেখিয়ে নিশ্চিত করা
  var request = getMailFilters();
  request.action = "adminMailPreview";

  adminCall(request, function (preview) {
    if (!preview.success || preview.count === 0) {
      showAlert(get("mailAlert"), "কোনো প্রাপক নেই।", false);
      return;
    }

    var question = bn(preview.count) + " জনকে এই ইমেইল পাঠাবেন?\nপাঠানোর পর ফেরানো যাবে না।";
    if (!window.confirm(question)) {
      return;
    }

    startSending(preview.count);
  });
});

var sentTotal = 0;
var failedTotal = 0;

function startSending(total) {
  sentTotal = 0;
  failedTotal = 0;
  setMailBusy(true);
  get("mailProgress").hidden = false;
  updateProgress(0, total);
  sendBatch(0, total);
}

function updateProgress(done, total) {
  var percent = total === 0 ? 0 : Math.round((done / total) * 100);
  get("mailFill").style.width = percent + "%";
  get("mailProgressText").textContent = "পাঠানো হচ্ছে… " + bn(done) + " / " + bn(total);
}

// এক ব্যাচ পাঠিয়ে পরেরটা ডাকা (সার্ভার একবারে ২০ জনকে পাঠায়)
function sendBatch(offset, total) {
  var request = getMailFilters();
  request.action = "adminMailSend";
  request.subject = get("mSubject").value;
  request.body = get("mBody").value;
  request.offset = offset;

  adminCall(
    request,

    function (result) {
      if (!result.success) {
        finishSending(result.message, false);
        return;
      }

      sentTotal = sentTotal + result.sent;
      failedTotal = failedTotal + result.failed;
      updateProgress(result.nextOffset, result.total);

      if (result.stoppedByQuota) {
        finishSending("আজকের ইমেইল সীমা শেষ হয়ে গেছে। " + bn(sentTotal) + " জনকে পাঠানো হয়েছে, বাকিদের আগামীকাল আবার পাঠান।", false);
      } else if (result.done) {
        var text = bn(sentTotal) + " জনকে ইমেইল পাঠানো হয়েছে।";
        if (failedTotal > 0) {
          text = text + " " + bn(failedTotal) + " জনের ক্ষেত্রে ব্যর্থ হয়েছে।";
        }
        finishSending(text, failedTotal === 0);
      } else {
        sendBatch(result.nextOffset, total);
      }
    },

    function () {
      finishSending("সংযোগ বিচ্ছিন্ন হয়েছে। " + bn(sentTotal) + " জনকে পাঠানো হয়েছে। আবার পাঠালে আগেরজনেরা দ্বিতীয়বার পাবে, তাই ফিল্টার সাবধানে দিন।", false);
    }
  );
}

function finishSending(message, success) {
  setMailBusy(false);
  get("mailProgress").hidden = true;
  showAlert(get("mailAlert"), message, success);
  refreshRecipients();
}


// ---------- ১৭. সব তথ্য দেখা: কলাম দেখানো, কপি, প্রিন্ট ----------

// "সব তথ্য দেখান" টিক: টেবিলে বাড়তি কলাম দেখানো/লুকানো (পছন্দ মনে রাখা হয়)
function applyAllCols() {
  var table = document.querySelector(".admin-table");
  table.classList.toggle("show-all", get("allCols").checked);

  try {
    localStorage.setItem("adminAllCols", get("allCols").checked ? "1" : "0");
  } catch (error) {
    // ব্রাউজার সংরক্ষণ বন্ধ থাকলে কিছু করার নেই
  }
}

get("allCols").checked = (function () {
  try {
    return localStorage.getItem("adminAllCols") === "1";
  } catch (error) {
    return false;
  }
})();

get("allCols").addEventListener("change", applyAllCols);
applyAllCols();

// লেখা ক্লিপবোর্ডে কপি করা
function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () {
      showToast("কপি হয়েছে: " + text);
    }, function () {
      showToast("কপি করা যায়নি");
    });
  } else {
    showToast("এই ব্রাউজারে কপি সমর্থিত নয়");
  }
}

// প্রতিযোগীর প্রোফাইল প্রিন্ট (admin.css এর print অংশ শুধু পপআপটা ছাপায়)
get("printBtn").addEventListener("click", function () {
  window.print();
});


// ---------- ১৮. স্বয়ংক্রিয় রিফ্রেশ ও কীবোর্ড শর্টকাট ----------

var AUTO_REFRESH_MS = 30000;   // কত মিলিসেকেন্ড পর পর রিফ্রেশ হবে (৩০ সেকেন্ড)
var autoTimer = null;

// টিক থাকলে প্রতি ৩০ সেকেন্ডে তালিকা নতুন করে আনা।
// শুধু তখনই, যখন "প্রতিযোগী" ট্যাব খোলা আছে আর পপআপ বন্ধ আছে
// (নইলে কাজের মাঝে তালিকা বদলে বিরক্ত করবে)।
function startAutoRefresh() {
  stopAutoRefresh();

  autoTimer = setInterval(function () {
    var peopleOpen = !get("tab-people").hidden;
    var modalClosed = modal.hidden;
    var notTyping = (document.activeElement !== get("fSearch"));

    if (peopleOpen && modalClosed && notTyping && getAdminToken() !== "") {
      loadPeople(currentPage);
    }
  }, AUTO_REFRESH_MS);
}

function stopAutoRefresh() {
  if (autoTimer !== null) {
    clearInterval(autoTimer);
    autoTimer = null;
  }
}

get("autoRefresh").addEventListener("change", function () {
  if (get("autoRefresh").checked) {
    startAutoRefresh();
    showToast("প্রতি " + bn(Math.round(AUTO_REFRESH_MS / 1000)) + " সেকেন্ডে তালিকা নিজে নিজে নতুন হবে");
  } else {
    stopAutoRefresh();
  }
});

// কীবোর্ড শর্টকাট: "/" চাপলে খোঁজার ঘরে যাওয়া (কোনো ঘরে লেখার সময় কাজ করবে না)
document.addEventListener("keydown", function (event) {
  var tag = event.target.tagName;
  var typing = (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT");

  if (event.key === "/" && !typing && !appView.hidden && modal.hidden) {
    event.preventDefault();
    openTab("people");
    get("fSearch").focus();
  }
});

// ---------- ১৪. পেজ খোলার সময় ----------
// আগে লগইন করা থাকলে (একই ট্যাবে রিলোড করলে) সরাসরি প্যানেল দেখাবে

if (getAdminToken() !== "") {
  showApp();
  loadMe();
  openTab("overview");
}
