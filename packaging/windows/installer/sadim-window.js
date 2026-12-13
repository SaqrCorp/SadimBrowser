/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Sadim's installer and uninstaller window: one page, one screen at a time. The window's NSIS side
 * (sadim-window.nsh) answers external.get(key) with a value or a string and external.act(command) with a result;
 * it starts Mozilla's silent install or uninstall and reports its progress. ES5 only: Windows runs this in MSHTML.
 * The page sends nothing anywhere. Its one address, the privacy policy on Sadim's website, opens in the default
 * browser only when the user presses its link on the first screen (act "privacy").
 */
(function () {
  "use strict";

  var ext = window.external;
  var doc = document;
  var state = {
    mode: "install",
    folder: "",
    shortcuts: [true, true, true],
    makeDefault: false,
    launch: true,
    deleteData: false,
    arabic: false,
  };
  var cache = {};

  function ask(key) {
    try {
      return String(ext.get(key));
    } catch (e) {
      return "";
    }
  }
  function perform(command) {
    try {
      return String(ext.act(command));
    } catch (e) {
      return "";
    }
  }
  /* A string, with its access key (&) and the right-to-left marks of the Windows dialogs taken out */
  function t(key) {
    if (!(key in cache)) {
      cache[key] = ask("s." + key).replace(/&(?=\S)/, "").replace(/\u200f/g, "");
    }
    return cache[key];
  }
  /* The values go in literally: a callback keeps "$&" and the like in a path from being read as patterns */
  function fill(text, values) {
    for (var i = 0; i < values.length; i++) {
      text = text.replace(i === 0 ? /%S|%1/ : new RegExp("%" + (i + 1)), literal(values[i]));
    }
    return text;
  }
  function literal(value) {
    return function () {
      return value;
    };
  }
  /* Numbers in the interface's digits: Arabic-Indic in Arabic */
  function num(n) {
    var s = String(n);
    if (!state.arabic) {
      return s;
    }
    return s.replace(/[0-9]/g, function (d) {
      return String.fromCharCode(0x0660 + Number(d));
    });
  }

  /* Elements */
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) {
      e.className = cls;
    }
    if (text !== undefined && text !== null) {
      e.textContent = text;
    }
    return e;
  }
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) {
      if (arguments[i]) {
        parent.appendChild(arguments[i]);
      }
    }
    return parent;
  }
  function icon(name, cls) {
    var span = el("span", cls || "ic");
    span.setAttribute("aria-hidden", "true");
    span.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter" focusable="false">' +
      (window.SADIM_ICONS[name] || "") +
      "</svg>";
    return span;
  }
  /* A path, always left to right inside the Arabic text */
  function path(text, cls) {
    var e = el("span", (cls ? cls + " " : "") + "ltr", text);
    e.setAttribute("dir", "ltr");
    return e;
  }
  function button(label, kind, onClick) {
    var b = el("button", "btn " + kind, label);
    b.type = "button";
    b.onclick = onClick;
    return b;
  }
  function row(iconName, title, value) {
    var r = el("div", "row");
    var text = el("div", "text");
    add(text, el("span", "value", title));
    if (value) {
      add(text, value);
    }
    return add(r, icon(iconName), text);
  }
  function checkbox(id, label, checked, sub, onChange) {
    var l = el("label", "check");
    l.setAttribute("for", id);
    var input = el("input");
    input.type = "checkbox";
    input.id = id;
    input.checked = checked;
    input.onclick = function () {
      onChange(input.checked);
    };
    var box = el("span", "box");
    box.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter" focusable="false">' +
      window.SADIM_ICONS.check +
      "</svg>";
    var text = el("span", "text", label);
    if (sub) {
      add(text, el("span", "sub muted", sub));
    }
    return add(l, input, box, text);
  }

  /* Puts a screen in the window: the body, the footer's note (an icon, its text and an optional link after it) and
     buttons; the first primary button takes focus */
  function screen(nodes, note, buttons) {
    var view = doc.getElementById("view");
    var foot = doc.getElementById("foot");
    view.innerHTML = "";
    foot.innerHTML = "";
    view.className = "view enter";
    for (var i = 0; i < nodes.length; i++) {
      add(view, nodes[i]);
    }
    var noteBox = el("div", "note muted");
    if (note) {
      var noteText = el("span", "", note[1]);
      if (note[2]) {
        add(noteText, doc.createTextNode(" "), note[2]);
      }
      add(noteBox, icon(note[0]), noteText);
    }
    add(foot, noteBox);
    var focus = null;
    for (var j = 0; j < buttons.length; j++) {
      add(foot, buttons[j]);
      if (!focus && / btn-(primary|danger)/.test(" " + buttons[j].className)) {
        focus = buttons[j];
      }
    }
    // Reading order of the screen changes, so assistive technology hears the new title.
    window.setTimeout(function () {
      view.className = "view shown";
      if (focus) {
        try {
          focus.focus();
        } catch (e) {}
      }
    }, 16);
  }
  function title(text) {
    var h = el("h1", "", text);
    h.setAttribute("tabindex", "-1");
    return h;
  }

  /* Details folded under a failure: what a person needs to ask for help, never the first thing shown */
  function details(lines) {
    var box = el("div", "details");
    var toggle = el("button", "link", t("DETAILS"));
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    add(toggle, icon("chevron-down", "chev"));
    var more = el("div", "more");
    for (var i = 0; i < lines.length; i++) {
      if (lines[i]) {
        add(more, path(lines[i]), el("br"));
      }
    }
    toggle.onclick = function () {
      var open = box.className.indexOf("open") < 0;
      box.className = open ? "details open" : "details";
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    };
    return add(box, toggle, more);
  }

  /* ---------- Installer ---------- */

  function shortcutList() {
    var names = [t("SC_DESKTOP"), t("SC_STARTMENU"), t("SC_TASKBAR")];
    var chosen = [];
    for (var i = 0; i < 3; i++) {
      if (state.shortcuts[i]) {
        chosen.push(names[i]);
      }
    }
    return chosen.length ? chosen.join(t("LIST_SEP")) : t("SHORTCUTS_NONE");
  }

  /* The privacy policy, in the installer's language, opened in the default browser */
  function privacyLink() {
    var link = el("button", "link", t("PRIVACY"));
    link.type = "button";
    link.onclick = function () {
      perform("privacy");
    };
    return link;
  }

  function ready() {
    var card = el("div", "card");
    add(
      card,
      row("user", t("ROW_USER")),
      row("folder", t("FOLDER"), path(state.folder, "value muted")),
      row("app-window", t("SHORTCUTS"), el("span", "value muted", shortcutList()))
    );
    screen(
      [title(t("READY_TITLE")), el("p", "lead", t("READY_LEAD")), card],
      ["shield-check", t("SENDS_NOTHING"), privacyLink()],
      [button(t("OPTIONS"), "btn-text", options), button(t("INSTALL"), "btn-primary", install)]
    );
  }

  function options() {
    var pathBox = path(state.folder, "path");
    var change = button(t("CHANGE"), "btn-quiet", function () {
      var picked = perform("browse");
      if (picked) {
        state.folder = picked;
        perform("folder:" + picked);
        pathBox.textContent = picked;
      }
    });
    var shortcuts = el("div", "inline");
    var names = ["SC_DESKTOP", "SC_STARTMENU", "SC_TASKBAR"];
    for (var i = 0; i < 3; i++) {
      (function (n) {
        add(
          shortcuts,
          checkbox("sc" + n, t(names[n]), state.shortcuts[n], null, function (on) {
            state.shortcuts[n] = on;
          })
        );
      })(i);
    }
    screen(
      [
        el("div", "label", t("FOLDER")),
        add(el("div", "field"), pathBox, change),
        el("div", "label", t("SHORTCUTS")),
        shortcuts,
        el("div", "gap"),
        checkbox("default", t("DEFAULT"), state.makeDefault, t("DEFAULT_NOTE"), function (on) {
          state.makeDefault = on;
        }),
        checkbox("launch", t("LAUNCH"), state.launch, null, function (on) {
          state.launch = on;
        }),
      ],
      null,
      [button(t("BACK"), "btn-text", ready), button(t("INSTALL"), "btn-primary", install)]
    );
  }

  function install() {
    perform("folder:" + state.folder);
    perform("shortcuts:" + (state.shortcuts[0] ? 1 : 0) + (state.shortcuts[1] ? 1 : 0) + (state.shortcuts[2] ? 1 : 0));
    var result = perform("install").split("|");
    if (result[0] === "started") {
      installing();
    } else if (result[0] === "running") {
      problem("triangle-exclamation-point", t("RUNNING_TITLE"), t("RUNNING_LEAD"), install);
    } else if (result[0] === "folder") {
      problem("folder", t("FOLDER_TITLE"), t("FOLDER_LEAD"), install, options);
    } else if (result[0] === "space") {
      var mb = t("MB");
      problem(
        "hard-drive",
        t("SPACE_TITLE"),
        fill(t("SPACE_LEAD"), [fill(mb, [num(result[1])]), fill(mb, [num(result[2])])]),
        install,
        options
      );
    } else {
      failed("-1");
    }
  }

  /* Something to fix before installing: what happened and what to do, with Try again */
  function problem(iconName, heading, text, retry, change) {
    var notice = add(el("div", "notice error"), icon(iconName), el("p", "", text));
    var buttons = [];
    buttons.push(change ? button(t("OPTIONS"), "btn-text", change) : button(t("CANCEL"), "btn-text", quit));
    buttons.push(button(t("TRY_AGAIN"), "btn-primary", retry));
    screen([title(heading), notice], null, buttons);
  }

  function failed(code) {
    var notice = add(el("div", "notice error"), icon("circle-exclamation-point"), el("p", "", t("FAILED_LEAD")));
    screen(
      [
        title(t("FAILED_TITLE")),
        notice,
        details([
          code ? fill(t("DETAILS_CODE"), [code]) : "",
          fill(t("DETAILS_LOG"), [state.folder + "\\install.log"]),
        ]),
      ],
      null,
      [button(t("CLOSE"), "btn-text", quit), button(t("TRY_AGAIN"), "btn-primary", install)]
    );
  }

  /* The steps a person can see happen: files, Windows, shortcuts */
  function progressScreen(heading, stepKeys) {
    var fillBar = el("i");
    var bar = add(el("div", "bar"), fillBar);
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    var pct = el("span", "pct", "");
    var live = el("p", "live", "");
    var list = el("ol", "steps");
    var items = [];
    for (var i = 0; i < stepKeys.length; i++) {
      var li = el("li");
      var dot = el("span", "dot");
      dot.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter" focusable="false">' +
        window.SADIM_ICONS.check +
        "</svg>";
      add(li, dot, el("span", "", t(stepKeys[i])));
      items.push(li);
      add(list, li);
    }
    screen([title(heading), add(el("div", "progress"), bar, pct), live, list], null, []);
    return {
      set: function (percent, step, line) {
        fillBar.style.width = percent + "%";
        bar.setAttribute("aria-valuenow", String(percent));
        pct.textContent = fill(t("PERCENT"), [num(percent)]);
        live.textContent = line;
        for (var j = 0; j < items.length; j++) {
          items[j].className = j < step ? "done" : j === step ? "now" : "";
        }
      },
    };
  }

  function installing() {
    var view = progressScreen(t("INSTALLING_TITLE"), ["STEP_COPY", "STEP_REGISTER", "STEP_SHORTCUTS"]);
    var shown = 0;
    view.set(0, 0, t("STEP_COPY"));
    function poll() {
      var p = ask("progress").split("|");
      var phase = p[0];
      var percent = Math.max(shown, Number(p[1]) || 0);
      shown = percent;
      if (phase === "copy") {
        view.set(percent, 0, t("STEP_COPY"));
      } else if (phase === "register") {
        view.set(percent, 1, t("STEP_REGISTER"));
      } else if (phase === "shortcuts") {
        view.set(percent, 2, t("STEP_SHORTCUTS"));
      } else if (phase === "done") {
        view.set(100, 3, "");
        window.setTimeout(installed, 400);
        return;
      } else {
        failed(p[2]);
        return;
      }
      window.setTimeout(poll, 250);
    }
    window.setTimeout(poll, 250);
  }

  function installed() {
    if (state.launch) {
      perform("launch:" + (state.makeDefault ? 1 : 0));
      screen([title(t("DONE_TITLE")), el("p", "lead", t("DONE_OPENING"))], null, []);
      // Close once Sadim's window is up, or after 20 seconds.
      var waited = 0;
      var wait = function () {
        waited += 500;
        if (ask("launched") === "1" || waited >= 20000) {
          quit();
        } else {
          window.setTimeout(wait, 500);
        }
      };
      window.setTimeout(wait, 500);
      return;
    }
    if (state.makeDefault) {
      perform("settings");
    }
    var lead = state.shortcuts[1] ? t("DONE_LEAD_MENU") : fill(t("DONE_LEAD_FOLDER"), [state.folder]);
    screen(
      [title(t("DONE_TITLE")), el("p", "lead", lead)],
      null,
      [
        button(t("CLOSE"), "btn-text", quit),
        button(t("OPEN"), "btn-primary", function () {
          perform("launch:0");
          quit();
        }),
      ]
    );
  }

  /* ---------- Uninstaller ---------- */

  function confirmUninstall() {
    var hasData = ask("hasdata") === "1";
    var card = el("div", "card");
    var dataTag = el("span", "tag muted", "");
    var appRow = row("app-window", t("UN_ROW_APP"), path(state.folder, "value muted"));
    add(appRow, el("span", "tag muted", t("UN_REMOVED")));
    var linksRow = row("mouse-pointer-click", t("UN_ROW_SHORTCUTS"));
    add(linksRow, el("span", "tag muted", t("UN_REMOVED")));
    add(card, appRow, linksRow);
    if (hasData) {
      add(card, add(row("bookmark", t("UN_ROW_DATA"), path(ask("data"), "value muted")), dataTag));
    }
    var go = button("", "btn-primary", uninstall);
    /* Ticked, the box says beside its label that deleting cannot be undone, the data row says Removed and the
       button turns red */
    var box = checkbox("delete", t("UN_DELETE_DATA"), state.deleteData, null, function (on) {
      state.deleteData = on;
      update();
    });
    var warn = el("span", "warn", t("UN_DELETE_WARN"));
    var spans = box.getElementsByTagName("span");
    add(spans[spans.length - 1], warn);
    function update() {
      dataTag.textContent = state.deleteData ? t("UN_REMOVED") : t("UN_KEPT");
      warn.style.display = state.deleteData ? "" : "none";
      go.textContent = state.deleteData ? t("UN_BUTTON_DELETE") : t("UN_BUTTON");
      go.className = state.deleteData ? "btn btn-danger" : "btn btn-primary";
    }
    var nodes = [title(t("UN_TITLE")), card];
    if (hasData) {
      nodes.push(box);
    } else {
      state.deleteData = false;
    }
    update();
    screen(nodes, null, [button(t("CANCEL"), "btn-text", quit), go]);
  }

  function uninstall() {
    var result = perform("uninstall:" + (state.deleteData ? 1 : 0));
    if (result === "started") {
      removing();
    } else if (result === "running") {
      problem("triangle-exclamation-point", t("RUNNING_TITLE"), t("RUNNING_LEAD"), uninstall);
    } else {
      unFailed("-1");
    }
  }

  function removing() {
    var steps = state.deleteData ? ["UN_LIVE_FILES", "UN_LIVE_DATA"] : ["UN_LIVE_FILES"];
    var view = progressScreen(t("UN_REMOVING_TITLE"), steps);
    var shown = 0;
    view.set(0, 0, "");
    function poll() {
      var p = ask("progress").split("|");
      var percent = Math.max(shown, Number(p[1]) || 0);
      shown = percent;
      if (p[0] === "files") {
        view.set(percent, 0, "");
      } else if (p[0] === "data") {
        view.set(percent, 1, "");
      } else if (p[0] === "done") {
        view.set(100, steps.length, "");
        window.setTimeout(uninstalled, 400);
        return;
      } else {
        unFailed(p[2]);
        return;
      }
      window.setTimeout(poll, 250);
    }
    window.setTimeout(poll, 250);
  }

  function uninstalled() {
    var nodes = [title(t("UN_DONE_TITLE"))];
    if (state.deleteData) {
      /* RmDir /REBOOTOK leaves locked files until the next restart without an error */
      nodes.push(el("p", "lead", ask("hasdata") === "1" ? t("UN_DONE_PENDING") : t("UN_DONE_DELETED")));
    } else if (ask("hasdata") === "1") {
      var p = el("p", "lead");
      var parts = t("UN_DONE_KEPT").split("%S");
      add(p, doc.createTextNode(parts[0]), path(ask("data")), doc.createTextNode(parts[1] || ""));
      nodes.push(p);
    }
    screen(nodes, null, [button(t("CLOSE"), "btn-primary", quit)]);
  }

  function unFailed(code) {
    var notice = add(el("div", "notice error"), icon("circle-exclamation-point"), el("p", "", t("UN_FAILED_LEAD")));
    screen(
      [title(t("UN_FAILED_TITLE")), notice, details([code ? fill(t("DETAILS_CODE"), [code]) : "", state.folder])],
      null,
      [button(t("CLOSE"), "btn-text", quit), button(t("TRY_AGAIN"), "btn-primary", uninstall)]
    );
  }

  function quit() {
    perform("quit");
  }

  /* ---------- Start ---------- */

  function start() {
    var root = doc.documentElement;
    var dir = ask("dir") === "rtl" ? "rtl" : "ltr";
    var lang = ask("lang") || "en-US";
    var theme = ask("theme") === "dark" ? "dark" : "light";
    state.arabic = lang === "ar";
    state.mode = ask("mode") === "uninstall" ? "uninstall" : "install";
    state.folder = ask("folder");
    root.setAttribute("dir", dir);
    root.setAttribute("lang", lang);
    root.className =
      "t-" + theme + (dir === "rtl" ? " rtl" : "") + (state.arabic ? " ar" : "") +
      (ask("motion") === "reduce" ? " rm" : "") + (ask("contrast") === "1" ? " hc" : "");

    // IBM Plex Sans Arabic from the package (or, in the uninstaller, its copy out of the folder being removed)
    var fonts = ask("fonts").replace(/\\/g, "/");
    if (fonts) {
      var base = "file:///" + encodeURI(fonts) + "/IBMPlexSansArabic-";
      var css =
        '@font-face { font-family: "IBM Plex Sans Arabic"; font-weight: 400; src: url("' + base +
        'Regular.ttf") format("truetype"); }\n' +
        '@font-face { font-family: "IBM Plex Sans Arabic"; font-weight: 700; src: url("' + base +
        'Bold.ttf") format("truetype"); }';
      var style = el("style");
      style.appendChild(doc.createTextNode(css));
      doc.getElementsByTagName("head")[0].appendChild(style);
    }

    var brand = ask("brand");
    doc.getElementById("name").textContent = brand;
    doc.title = brand;
    doc.getElementById("mark").innerHTML = window.SADIM_MARKS[theme === "dark" ? "dark" : "light"];
    if (state.mode === "uninstall") {
      confirmUninstall();
    } else {
      ready();
    }
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
