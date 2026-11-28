(function () {
  "use strict";

  var STORAGE_KEY = "xiaozhangben-entries-v1";

  var EXPENSE_CATEGORIES = [
    { id: "餐饮", emoji: "🍜" },
    { id: "交通", emoji: "🚌" },
    { id: "购物", emoji: "🛍️" },
    { id: "娱乐", emoji: "🎬" },
    { id: "住房", emoji: "🏠" },
    { id: "医疗", emoji: "💊" },
    { id: "教育", emoji: "📚" },
    { id: "日用", emoji: "🧺" },
    { id: "其他", emoji: "📦" }
  ];

  var INCOME_CATEGORIES = [
    { id: "工资", emoji: "💼" },
    { id: "奖金", emoji: "🎁" },
    { id: "理财", emoji: "📈" },
    { id: "兼职", emoji: "💻" },
    { id: "其他", emoji: "✨" }
  ];

  var CATEGORY_COLORS = {
    "餐饮": "#e07a5f",
    "交通": "#3d7ea6",
    "购物": "#c9a227",
    "娱乐": "#8e6bbf",
    "住房": "#2a6b5a",
    "医疗": "#c2451e",
    "教育": "#4c6ef5",
    "日用": "#7b6b53",
    "工资": "#1f7a5c",
    "奖金": "#d97706",
    "理财": "#0f766e",
    "兼职": "#2563eb",
    "其他": "#78716c"
  };

  var entries = [];
  var viewMonth = currentMonth();
  var editingId = null;
  var pendingDeleteId = null;
  var categoryChart = null;
  var trendChart = null;
  var toastTimer = null;

  var $ = function (id) {
    return document.getElementById(id);
  };

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function currentMonth() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function monthLabel(ym) {
    var parts = ym.split("-");
    return parts[0] + "年" + Number(parts[1]) + "月";
  }

  function shiftMonth(ym, delta) {
    var parts = ym.split("-");
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1 + delta, 1);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1);
  }

  function daysInMonth(ym) {
    var parts = ym.split("-");
    return new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  }

  function formatMoney(n) {
    var sign = n < 0 ? "-" : "";
    return (
      sign +
      "¥" +
      Math.abs(n).toLocaleString("zh-CN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    );
  }

  function formatShortDate(iso) {
    var parts = iso.split("-");
    if (parts.length !== 3) return iso;
    return Number(parts[1]) + "月" + Number(parts[2]) + "日";
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function categoriesFor(type) {
    return type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  }

  function emojiFor(type, category) {
    var list = categoriesFor(type);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === category) return list[i].emoji;
    }
    return "📦";
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      entries = Array.isArray(parsed) ? parsed.filter(isValidStoredEntry) : [];
    } catch (e) {
      entries = [];
    }
  }

  function isValidStoredEntry(e) {
    return (
      e &&
      typeof e === "object" &&
      typeof e.id === "string" &&
      (e.type === "income" || e.type === "expense") &&
      typeof e.amount === "number" &&
      isFinite(e.amount) &&
      e.amount > 0 &&
      typeof e.category === "string" &&
      typeof e.date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(e.date)
    );
  }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }

  function monthEntries() {
    return entries.filter(function (e) {
      return e.date && e.date.slice(0, 7) === viewMonth;
    });
  }

  function summarize(list) {
    var income = 0;
    var expense = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].type === "income") income += list[i].amount;
      else expense += list[i].amount;
    }
    income = round2(income);
    expense = round2(expense);
    return { income: income, expense: expense, balance: round2(income - expense) };
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function showToast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2200);
  }

  function setError(id, msg) {
    var el = $(id);
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.textContent = msg;
  }

  function clearErrors() {
    setError("err-amount", "");
    setError("err-category", "");
    setError("err-date", "");
    setError("err-note", "");
  }

  function selectedType() {
    var checked = document.querySelector('input[name="type"]:checked');
    return checked ? checked.value : "expense";
  }

  function renderChips(selected) {
    var type = selectedType();
    var list = categoriesFor(type);
    var box = $("category-chips");
    box.innerHTML = list
      .map(function (c) {
        var sel = c.id === selected ? " selected" : "";
        return (
          '<button type="button" class="chip' +
          sel +
          '" data-category="' +
          escapeHtml(c.id) +
          '">' +
          c.emoji +
          " " +
          escapeHtml(c.id) +
          "</button>"
        );
      })
      .join("");
    if (selected && list.some(function (c) { return c.id === selected; })) {
      $("category").value = selected;
    } else {
      $("category").value = "";
    }
  }

  function openSheet(entry) {
    clearErrors();
    editingId = entry ? entry.id : null;
    $("form-title").textContent = entry ? "编辑记账" : "记一笔";
    $("btn-save").textContent = entry ? "保存修改" : "保存";
    var type = entry ? entry.type : "expense";
    document.querySelector('input[name="type"][value="' + type + '"]').checked = true;
    $("amount").value = entry ? String(entry.amount) : "";
    $("date").value = entry ? entry.date : todayISO();
    $("note").value = entry ? entry.note || "" : "";
    renderChips(entry ? entry.category : "");
    $("sheet-overlay").hidden = false;
    setTimeout(function () {
      $("amount").focus();
    }, 50);
  }

  function closeSheet() {
    $("sheet-overlay").hidden = true;
    editingId = null;
    $("entry-form").reset();
    clearErrors();
  }

  function validateForm() {
    clearErrors();
    var ok = true;
    var amountRaw = $("amount").value.trim();
    var amount = Number(amountRaw);
    if (!amountRaw) {
      setError("err-amount", "请输入金额");
      ok = false;
    } else if (!isFinite(amount) || amount <= 0) {
      setError("err-amount", "金额必须大于 0");
      ok = false;
    } else if (amount > 99999999.99) {
      setError("err-amount", "金额太大了");
      ok = false;
    } else if (!/^\d+(\.\d{1,2})?$/.test(amountRaw)) {
      setError("err-amount", "最多保留两位小数");
      ok = false;
    }

    var category = $("category").value;
    var type = selectedType();
    var allowed = categoriesFor(type).some(function (c) {
      return c.id === category;
    });
    if (!category || !allowed) {
      setError("err-category", "请选择分类");
      ok = false;
    }

    var date = $("date").value;
    if (!date) {
      setError("err-date", "请选择日期");
      ok = false;
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError("err-date", "日期格式不正确");
      ok = false;
    } else {
      var parsed = new Date(date + "T00:00:00");
      if (isNaN(parsed.getTime())) {
        setError("err-date", "日期无效");
        ok = false;
      }
    }

    var note = $("note").value;
    if (note.length > 80) {
      setError("err-note", "备注不能超过 80 个字");
      ok = false;
    }

    return ok;
  }

  function onSubmit(ev) {
    ev.preventDefault();
    if (!validateForm()) return;

    var record = {
      id: editingId || uid(),
      type: selectedType(),
      amount: round2(Number($("amount").value.trim())),
      category: $("category").value,
      date: $("date").value,
      note: $("note").value.trim(),
      createdAt: Date.now()
    };

    if (editingId) {
      var idx = indexById(editingId);
      if (idx >= 0) {
        record.createdAt = entries[idx].createdAt || record.createdAt;
        record.updatedAt = Date.now();
        entries[idx] = record;
      } else {
        entries.push(record);
      }
      showToast("已保存修改");
    } else {
      entries.push(record);
      showToast("已记下这一笔");
    }

    persist();
    closeSheet();
    render();
  }

  function indexById(id) {
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].id === id) return i;
    }
    return -1;
  }

  function askDelete(id) {
    pendingDeleteId = id;
    $("confirm-overlay").hidden = false;
  }

  function confirmDelete() {
    if (!pendingDeleteId) return;
    entries = entries.filter(function (e) {
      return e.id !== pendingDeleteId;
    });
    pendingDeleteId = null;
    persist();
    $("confirm-overlay").hidden = true;
    showToast("已删除");
    render();
  }

  function renderSummary() {
    var s = summarize(monthEntries());
    $("sum-income").textContent = formatMoney(s.income);
    $("sum-expense").textContent = formatMoney(s.expense);
    $("sum-balance").textContent = formatMoney(s.balance);
    $("sum-balance").parentElement.classList.toggle("negative", s.balance < 0);
  }

  function renderList() {
    var list = monthEntries().slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    $("list-count").textContent = list.length + " 笔";
    $("list-empty").hidden = list.length > 0;
    $("entry-list").innerHTML = list
      .map(function (e) {
        var sign = e.type === "income" ? "+" : "-";
        var note = e.note ? " · " + escapeHtml(e.note) : "";
        return (
          '<li class="entry ' +
          e.type +
          '" data-id="' +
          escapeHtml(e.id) +
          '">' +
          '<div class="entry-icon" aria-hidden="true">' +
          emojiFor(e.type, e.category) +
          "</div>" +
          '<div class="entry-main">' +
          '<div class="entry-row">' +
          '<span class="entry-cat">' +
          escapeHtml(e.category) +
          "</span>" +
          '<span class="entry-amount">' +
          sign +
          formatMoney(e.amount) +
          "</span>" +
          "</div>" +
          '<div class="entry-meta">' +
          formatShortDate(e.date) +
          note +
          "</div>" +
          "</div>" +
          '<div class="entry-actions">' +
          '<button type="button" class="edit" data-action="edit" data-id="' +
          escapeHtml(e.id) +
          '">编辑</button>' +
          '<button type="button" class="del" data-action="delete" data-id="' +
          escapeHtml(e.id) +
          '">删除</button>' +
          "</div>" +
          "</li>"
        );
      })
      .join("");
  }

  function renderMonthBar() {
    $("month-label").textContent = monthLabel(viewMonth);
    $("this-month").hidden = viewMonth === currentMonth();
  }

  function chartReady() {
    return typeof window.Chart === "function";
  }

  function renderCharts() {
    if (!chartReady()) return;
    var list = monthEntries();
    renderCategoryChart(list);
    renderTrendChart(list);
  }

  function renderCategoryChart(list) {
    var expenses = list.filter(function (e) {
      return e.type === "expense";
    });
    var empty = $("cat-empty");
    var canvas = $("chart-category");
    if (!expenses.length) {
      empty.hidden = false;
      canvas.style.display = "none";
      if (categoryChart) {
        categoryChart.destroy();
        categoryChart = null;
      }
      return;
    }
    empty.hidden = true;
    canvas.style.display = "block";

    var totals = {};
    for (var i = 0; i < expenses.length; i++) {
      var c = expenses[i].category;
      totals[c] = round2((totals[c] || 0) + expenses[i].amount);
    }
    var labels = Object.keys(totals);
    var data = labels.map(function (k) {
      return totals[k];
    });
    var colors = labels.map(function (k) {
      return CATEGORY_COLORS[k] || "#78716c";
    });

    var cfg = {
      type: "doughnut",
      data: {
        labels: labels,
        datasets: [
          {
            data: data,
            backgroundColor: colors,
            borderColor: "#fffdf8",
            borderWidth: 2,
            hoverOffset: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "58%",
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              boxWidth: 10,
              padding: 10,
              font: { size: 11, family: "inherit" },
              color: "#1a1612"
            }
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return " " + ctx.label + "  " + formatMoney(ctx.parsed);
              }
            }
          }
        }
      }
    };

    if (categoryChart) {
      categoryChart.data = cfg.data;
      categoryChart.update();
    } else {
      categoryChart = new Chart(canvas, cfg);
    }
  }

  function renderTrendChart(list) {
    var empty = $("trend-empty");
    var canvas = $("chart-trend");
    if (!list.length) {
      empty.hidden = false;
      canvas.style.display = "none";
      if (trendChart) {
        trendChart.destroy();
        trendChart = null;
      }
      return;
    }
    empty.hidden = true;
    canvas.style.display = "block";

    var n = daysInMonth(viewMonth);
    var labels = [];
    var income = [];
    var expense = [];
    var incMap = {};
    var expMap = {};
    for (var i = 0; i < list.length; i++) {
      var day = Number(list[i].date.slice(8, 10));
      if (list[i].type === "income") incMap[day] = (incMap[day] || 0) + list[i].amount;
      else expMap[day] = (expMap[day] || 0) + list[i].amount;
    }
    for (var d = 1; d <= n; d++) {
      labels.push(String(d));
      income.push(round2(incMap[d] || 0));
      expense.push(round2(expMap[d] || 0));
    }

    var hasIncome = income.some(function (v) { return v > 0; });
    var hasExpense = expense.some(function (v) { return v > 0; });
    var datasets = [];
    if (hasExpense) {
      datasets.push({
        label: "支出",
        data: expense,
        backgroundColor: "rgba(194, 69, 30, 0.85)",
        borderRadius: 3,
        maxBarThickness: 8,
        yAxisID: hasIncome ? "yExpense" : "y"
      });
    }
    if (hasIncome) {
      datasets.push({
        label: "收入",
        data: income,
        backgroundColor: "rgba(31, 122, 92, 0.85)",
        borderRadius: 3,
        maxBarThickness: 8,
        yAxisID: hasExpense ? "yIncome" : "y"
      });
    }

    var moneyTick = {
      color: "#6f675e",
      font: { size: 10 },
      callback: function (v) {
        return "¥" + v;
      }
    };
    var scales = {
      x: {
        grid: { display: false },
        ticks: {
          color: "#6f675e",
          font: { size: 10 },
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 10
        }
      }
    };
    if (hasIncome && hasExpense) {
      scales.yExpense = {
        beginAtZero: true,
        position: "left",
        grid: { color: "rgba(230, 223, 210, 0.9)" },
        ticks: Object.assign({}, moneyTick, { color: "#c2451e" })
      };
      scales.yIncome = {
        beginAtZero: true,
        position: "right",
        grid: { display: false },
        ticks: Object.assign({}, moneyTick, { color: "#1f7a5c" })
      };
    } else {
      scales.y = {
        beginAtZero: true,
        grid: { color: "rgba(230, 223, 210, 0.9)" },
        ticks: moneyTick
      };
    }

    var cfg = {
      type: "bar",
      data: { labels: labels, datasets: datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: scales,
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              boxWidth: 10,
              padding: 10,
              font: { size: 11 },
              color: "#1a1612"
            }
          },
          tooltip: {
            callbacks: {
              title: function (items) {
                if (!items.length) return "";
                var parts = viewMonth.split("-");
                return Number(parts[1]) + "月" + items[0].label + "日";
              },
              label: function (ctx) {
                return " " + ctx.dataset.label + "  " + formatMoney(ctx.parsed.y);
              }
            }
          }
        }
      }
    };

    if (trendChart) {
      trendChart.destroy();
      trendChart = null;
    }
    trendChart = new Chart(canvas, cfg);
  }

  function render() {
    renderMonthBar();
    renderSummary();
    renderList();
    renderCharts();
  }

  function csvEscape(s) {
    s = String(s);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv() {
    var rows = entries.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    var lines = ["日期,类型,分类,金额,备注"];
    for (var i = 0; i < rows.length; i++) {
      var e = rows[i];
      lines.push(
        [
          e.date,
          e.type === "income" ? "收入" : "支出",
          e.category,
          e.amount.toFixed(2),
          e.note || ""
        ]
          .map(csvEscape)
          .join(",")
      );
    }
    var blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8"
    });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "记账_" + todayISO() + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 0);
    showToast(rows.length ? "已导出 " + rows.length + " 笔记录" : "已导出空表格");
  }

  function parseCsvLine(line) {
    var out = [];
    var cur = "";
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cur += ch;
        }
      } else if (ch === ",") {
        out.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  }

  function normalizeDate(s) {
    s = String(s).trim().replace(/\//g, "-");
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) {
      var p = s.split("-");
      return p[0] + "-" + pad2(Number(p[1])) + "-" + pad2(Number(p[2]));
    }
    return "";
  }

  function importCsvText(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    var rawLines = text.split(/\r\n|\n|\r/).filter(function (l) {
      return l.trim() !== "";
    });
    if (!rawLines.length) {
      showToast("文件是空的");
      return;
    }

    var start = 0;
    var first = parseCsvLine(rawLines[0]).map(function (c) {
      return c.trim();
    });
    if (first.indexOf("日期") !== -1 || first.indexOf("金额") !== -1) start = 1;

    var added = 0;
    var skipped = 0;
    for (var i = start; i < rawLines.length; i++) {
      var cols = parseCsvLine(rawLines[i]);
      if (cols.length < 4) {
        skipped++;
        continue;
      }
      var date = normalizeDate(cols[0]);
      var typeLabel = String(cols[1]).trim();
      var type =
        typeLabel === "收入" || typeLabel.toLowerCase() === "income"
          ? "income"
          : typeLabel === "支出" || typeLabel.toLowerCase() === "expense"
            ? "expense"
            : "";
      var category = String(cols[2]).trim();
      var amount = Number(String(cols[3]).trim().replace(/¥|,/g, ""));
      var note = cols.length > 4 ? String(cols[4]).trim() : "";
      var allowed = type && categoriesFor(type).some(function (c) {
        return c.id === category;
      });
      if (!date || !type || !allowed || !isFinite(amount) || amount <= 0) {
        skipped++;
        continue;
      }
      var dup = entries.some(function (e) {
        return (
          e.date === date &&
          e.type === type &&
          e.category === category &&
          e.amount === round2(amount) &&
          (e.note || "") === note
        );
      });
      if (dup) {
        skipped++;
        continue;
      }
      entries.push({
        id: uid(),
        type: type,
        amount: round2(amount),
        category: category,
        date: date,
        note: note.slice(0, 80),
        createdAt: Date.now()
      });
      added++;
    }
    if (added) persist();
    render();
    var msg = "导入 " + added + " 笔";
    if (skipped) msg += "，跳过 " + skipped + " 笔";
    showToast(msg);
  }

  function bind() {
    $("fab").addEventListener("click", function () {
      openSheet(null);
    });
    $("btn-cancel").addEventListener("click", closeSheet);
    $("sheet-overlay").addEventListener("click", function (ev) {
      if (ev.target === $("sheet-overlay")) closeSheet();
    });
    $("entry-form").addEventListener("submit", onSubmit);

    document.querySelectorAll('input[name="type"]').forEach(function (el) {
      el.addEventListener("change", function () {
        renderChips($("category").value);
      });
    });

    $("category-chips").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-category]");
      if (!btn) return;
      $("category").value = btn.getAttribute("data-category");
      var chips = $("category-chips").querySelectorAll(".chip");
      for (var i = 0; i < chips.length; i++) {
        chips[i].classList.toggle(
          "selected",
          chips[i].getAttribute("data-category") === $("category").value
        );
      }
      setError("err-category", "");
    });

    $("prev-month").addEventListener("click", function () {
      viewMonth = shiftMonth(viewMonth, -1);
      render();
    });
    $("next-month").addEventListener("click", function () {
      viewMonth = shiftMonth(viewMonth, 1);
      render();
    });
    $("this-month").addEventListener("click", function () {
      viewMonth = currentMonth();
      render();
    });

    $("entry-list").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-action]");
      if (!btn) return;
      var id = btn.getAttribute("data-id");
      var action = btn.getAttribute("data-action");
      if (action === "edit") {
        var idx = indexById(id);
        if (idx >= 0) openSheet(entries[idx]);
      } else if (action === "delete") {
        askDelete(id);
      }
    });

    $("btn-confirm-cancel").addEventListener("click", function () {
      pendingDeleteId = null;
      $("confirm-overlay").hidden = true;
    });
    $("btn-confirm-delete").addEventListener("click", confirmDelete);
    $("confirm-overlay").addEventListener("click", function (ev) {
      if (ev.target === $("confirm-overlay")) {
        pendingDeleteId = null;
        $("confirm-overlay").hidden = true;
      }
    });

    $("btn-export").addEventListener("click", exportCsv);
    $("btn-import").addEventListener("click", function () {
      $("import-file").click();
    });
    $("import-file").addEventListener("change", function () {
      var file = $("import-file").files && $("import-file").files[0];
      $("import-file").value = "";
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        importCsvText(String(reader.result || ""));
      };
      reader.onerror = function () {
        showToast("读取文件失败");
      };
      reader.readAsText(file, "UTF-8");
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        if (!$("confirm-overlay").hidden) {
          pendingDeleteId = null;
          $("confirm-overlay").hidden = true;
        } else if (!$("sheet-overlay").hidden) {
          closeSheet();
        }
      }
    });
  }

  function boot() {
    load();
    bind();
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
