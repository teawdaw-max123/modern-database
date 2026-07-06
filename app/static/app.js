(function () {
  "use strict";

  var nav = document.querySelector(".sidebar-nav");
  var searchInput = document.querySelector(".side-search input");

  // ---- Collapse helpers ----
  function toggleBranch(btn, open) {
    var li = btn.closest("li");
    if (!li) return;
    var kids = li.querySelector(":scope > .nav-children");
    var arts = li.querySelector(":scope > .nav-articles");
    btn.classList.toggle("open", open);
    if (kids) kids.classList.toggle("collapsed", !open);
    if (arts) arts.classList.toggle("collapsed", !open);
  }

  function collapseAll() {
    document.querySelectorAll(".nav-toggle:not(.empty)").forEach(function (btn) {
      toggleBranch(btn, false);
    });
  }

  function expandActivePath() {
    var path = window.location.pathname;
    document.querySelectorAll(".nav-row").forEach(function (row) {
      var url = row.getAttribute("data-section-url") || row.getAttribute("data-article-url");
      if (url && url === path) {
        row.classList.add("active");
        // Open the active section's OWN children/articles too.
        var ownToggle = row.querySelector(":scope > .nav-toggle:not(.empty)");
        if (ownToggle) toggleBranch(ownToggle, true);
        var node = row.closest("li");
        while (node) {
          var wrap = node.parentElement;
          if (wrap && (wrap.classList.contains("nav-children") || wrap.classList.contains("nav-articles"))) {
            wrap.classList.remove("collapsed");
            var ownerLi = wrap.closest("li");
            if (ownerLi) {
              var t = ownerLi.querySelector(":scope > .nav-row > .nav-toggle");
              if (t) t.classList.add("open");
            }
            node = ownerLi;
          } else break;
        }
      }
    });
  }

  // Wire up toggle buttons
  document.querySelectorAll(".nav-toggle:not(.empty)").forEach(function (btn) {
    btn.addEventListener("click", function () {
      toggleBranch(btn, !btn.classList.contains("open"));
    });
  });

  collapseAll();
  expandActivePath();

  // ---- Live filter of the tree ----
  var noResults = null;
  if (nav) {
    noResults = document.createElement("p");
    noResults.className = "side-empty";
    noResults.textContent = "Ничего не найдено";
    noResults.style.display = "none";
    nav.appendChild(noResults);
  }

  function resetFilter() {
    if (!nav) return;
    nav.querySelectorAll("li").forEach(function (li) {
      li.style.display = "";
      li.removeAttribute("data-match");
    });
    if (noResults) noResults.style.display = "none";
    collapseAll();
    expandActivePath();
  }

  function applyFilter(q) {
    if (!nav) return;
    if (!q) { resetFilter(); return; }
    var lis = nav.querySelectorAll("li");
    lis.forEach(function (li) { li.setAttribute("data-match", "0"); });

    var any = false;
    nav.querySelectorAll(".nav-link").forEach(function (link) {
      if (link.textContent.toLowerCase().indexOf(q) !== -1) {
        any = true;
        var li = link.closest("li");
        while (li && nav.contains(li)) {
          li.setAttribute("data-match", "1");
          var parentLi = li.parentElement ? li.parentElement.closest("li") : null;
          li = parentLi;
        }
      }
    });

    lis.forEach(function (li) {
      li.style.display = li.getAttribute("data-match") === "1" ? "" : "none";
    });
    // Expand everything that survived the filter.
    nav.querySelectorAll(".nav-children, .nav-articles").forEach(function (c) { c.classList.remove("collapsed"); });
    nav.querySelectorAll(".nav-toggle:not(.empty)").forEach(function (t) { t.classList.add("open"); });
    if (noResults) noResults.style.display = any ? "none" : "block";
  }

  if (searchInput) {
    searchInput.addEventListener("input", function () {
      applyFilter(this.value.trim().toLowerCase());
    });
    // Esc clears the quick filter.
    searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { this.value = ""; resetFilter(); this.blur(); }
    });
  }

  // ---- "/" focuses search ----
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && searchInput) {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchInput.focus();
      }
    }
  });

  // ---- Emoji icon picker ----
  document.querySelectorAll(".icon-picker").forEach(function (picker) {
    var input = picker.querySelector(".icon-input");
    picker.querySelectorAll(".icon-choice").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (input) input.value = btn.getAttribute("data-icon");
      });
    });
  });

  // ---- Insert image token into article text at cursor ----
  var body = document.getElementById("article-body");
  document.querySelectorAll(".insert-img").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!body) return;
      var token = btn.getAttribute("data-token");
      var start = body.selectionStart || 0;
      var end = body.selectionEnd || 0;
      var v = body.value;
      var ins = (start > 0 && v[start - 1] !== "\n" ? "\n" : "") + token + "\n";
      body.value = v.slice(0, start) + ins + v.slice(end);
      body.focus();
      body.selectionStart = body.selectionEnd = start + ins.length;
    });
  });

  // ---- Auto-scroll to the "add subsection" form when opened via link ----
  var addSub = document.getElementById("add-sub");
  if (addSub && addSub.open) {
    addSub.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ---- Drag & drop to move/reorder sections ----
  (function () {
    var meta = document.querySelector('meta[name="csrf-token"]');
    var csrf = meta ? meta.getAttribute("content") : "";
    var dragged = null;      // the row being dragged
    var dropTarget = null;   // current row under pointer
    var dropPos = null;      // 'before' | 'after' | 'inside'

    function clearMarks() {
      document.querySelectorAll(".nav-row").forEach(function (r) {
        r.classList.remove("drop-before", "drop-after", "drop-inside");
      });
    }

    document.querySelectorAll('.nav-row[draggable="true"]').forEach(function (row) {
      row.addEventListener("dragstart", function (e) {
        dragged = row;
        row.classList.add("dragging");
        if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", row.getAttribute("data-section-id")); }
      });
      row.addEventListener("dragend", function () {
        row.classList.remove("dragging");
        clearMarks();
        dragged = null; dropTarget = null; dropPos = null;
      });
    });

    document.querySelectorAll(".nav-row[data-manageable]").forEach(function (row) {
      row.addEventListener("dragover", function (e) {
        if (!dragged || row === dragged) return;
        e.preventDefault();
        var rect = row.getBoundingClientRect();
        var y = e.clientY - rect.top;
        clearMarks();
        dropTarget = row;
        if (y < rect.height * 0.3) { dropPos = "before"; row.classList.add("drop-before"); }
        else if (y > rect.height * 0.7) { dropPos = "after"; row.classList.add("drop-after"); }
        else { dropPos = "inside"; row.classList.add("drop-inside"); }
      });
      row.addEventListener("drop", function (e) {
        if (!dragged || !dropTarget || row === dragged) return;
        e.preventDefault();
        var sectionId = dragged.getAttribute("data-section-id");
        var targetId = dropTarget.getAttribute("data-section-id");
        var pos = dropPos;
        clearMarks();
        fetch("/section/" + sectionId + "/move", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
          body: JSON.stringify({ target_id: parseInt(targetId, 10), position: pos }),
        }).then(function (r) {
          if (r.ok) { window.location.reload(); }
          else { alert("Не удалось переместить раздел (нет прав или недопустимое место)."); }
        }).catch(function () { alert("Ошибка сети при перемещении."); });
      });
    });
  })();

  // ---- Mobile sidebar toggle ----
  var toggle = document.getElementById("menuToggle");
  var sidebar = document.getElementById("sidebar");
  if (toggle && sidebar) {
    toggle.addEventListener("click", function () { sidebar.classList.toggle("open"); });
    var content = document.querySelector(".content");
    if (content) content.addEventListener("click", function () { sidebar.classList.remove("open"); });
  }
})();
