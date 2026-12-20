/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The two functions that run inside a page (SaqrCorp/SShield-Extended's docs/DETECTION.md section
// 4.2). Playwright serialises them, so each must stand alone: no imports, no
// names from this file.
//
// installHooks runs before any page script. It records what the page tries to
// do with the clipboard, canvas, WebAssembly, workers and new scripts, and it
// makes sure no form leaves the page. extractPage runs after load and reads the
// page's shape.

export function installHooks() {
  const S = {
    clipboard: [],
    decoded: [],
    canvas: [],
    fontsUsed: 0,
    wasm: [],
    workers: [],
    rtc: 0,
    audio: 0,
    hardwareReads: 0,
    battery: 0,
    opens: [],
    writes: [],
    dynamicScripts: [],
    submitsBlocked: 0,
    fullscreen: 0,
    keyboardLock: 0,
    pointerLock: 0,
    notifications: 0,
    filePicker: 0,
  };
  Object.defineProperty(window, "__sshield", { value: S, enumerable: false });

  const push = (list, item) => {
    if (list.length < 50) {
      list.push(item);
    }
  };
  const where = () => {
    try {
      for (const line of new Error().stack.split("\n").slice(2)) {
        const m = line.match(/(https?:\/\/[^\s)]+?)(?::\d+){1,2}\)?\s*$/);
        if (m) {
          return m[1].slice(0, 300);
        }
      }
    } catch {
      // No stack, no attribution.
    }
    return "";
  };
  const hook = (target, name, make) => {
    try {
      const orig = target[name];
      if (typeof orig != "function") {
        return;
      }
      const wrapped = make(orig);
      Object.defineProperty(wrapped, "name", { value: orig.name });
      target[name] = wrapped;
    } catch {
      // A page that locked the object keeps its own behaviour.
    }
  };

  // A browser driven by a program says so; a visitor's does not.
  try {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false, configurable: true });
  } catch {
    // Left as it is.
  }

  // Clipboard: record what a page puts there, and never touch the real one.
  if (typeof Clipboard != "undefined") {
    hook(Clipboard.prototype, "writeText", () =>
      function (text) {
        push(S.clipboard, { text: String(text).slice(0, 2000), via: "writeText", script: where() });
        return Promise.resolve();
      }
    );
    hook(Clipboard.prototype, "write", () =>
      function () {
        push(S.clipboard, { text: "", via: "write", script: where() });
        return Promise.resolve();
      }
    );
  }
  hook(Document.prototype, "execCommand", orig =>
    function (command, ...rest) {
      if (/^(copy|cut)$/i.test(String(command))) {
        let text = "";
        try {
          const el = document.activeElement;
          if (el && typeof el.value == "string" && el.selectionStart != null) {
            text = el.value.slice(el.selectionStart, el.selectionEnd);
          }
          text = text || String(getSelection());
        } catch {
          // Empty text is still a copy.
        }
        push(S.clipboard, { text: text.slice(0, 2000), via: "execCommand", script: where() });
        return true;
      }
      return orig.call(this, command, ...rest);
    }
  );
  hook(window, "atob", orig =>
    function (data) {
      const out = orig.call(this, data);
      push(S.decoded, String(out).slice(0, 600));
      return out;
    }
  );

  // Canvas: the features Englehardt and Narayanan used to call a read-back a fingerprint.
  if (typeof CanvasRenderingContext2D != "undefined") {
    const canvasState = new WeakMap();
    const fonts = new Set();
    const state = canvas => {
      let s = canvasState.get(canvas);
      if (!s) {
        s = { chars: new Set(), colors: new Set(), saved: false };
        canvasState.set(canvas, s);
      }
      return s;
    };
    const proto = CanvasRenderingContext2D.prototype;
    for (const fn of ["fillText", "strokeText"]) {
      hook(proto, fn, orig =>
        function (text, ...rest) {
          try {
            const s = state(this.canvas);
            for (const ch of String(text)) {
              s.chars.add(ch);
            }
            s.colors.add(String(this.fillStyle));
          } catch {
            // Skip.
          }
          return orig.call(this, text, ...rest);
        }
      );
    }
    hook(proto, "fillRect", orig =>
      function (...a) {
        try {
          state(this.canvas).colors.add(String(this.fillStyle));
        } catch {
          // Skip.
        }
        return orig.apply(this, a);
      }
    );
    for (const fn of ["save", "restore"]) {
      hook(proto, fn, orig =>
        function (...a) {
          try {
            state(this.canvas).saved = true;
          } catch {
            // Skip.
          }
          return orig.apply(this, a);
        }
      );
    }
    hook(proto, "measureText", orig =>
      function (...a) {
        try {
          fonts.add(this.font);
          S.fontsUsed = fonts.size;
        } catch {
          // Skip.
        }
        return orig.apply(this, a);
      }
    );
    const readBack = (via, canvasOf) => orig =>
      function (...a) {
        try {
          const canvas = canvasOf(this);
          const s = state(canvas);
          push(S.canvas, { via, w: canvas.width, h: canvas.height, chars: s.chars.size, colors: s.colors.size, saved: s.saved, script: where() });
        } catch {
          // Skip.
        }
        return orig.apply(this, a);
      };
    hook(HTMLCanvasElement.prototype, "toDataURL", readBack("toDataURL", c => c));
    hook(HTMLCanvasElement.prototype, "toBlob", readBack("toBlob", c => c));
    hook(proto, "getImageData", readBack("getImageData", c => c.canvas));
  }

  // WebAssembly and workers: a miner needs both.
  if (typeof WebAssembly != "undefined") {
    for (const fn of ["instantiate", "compile"]) {
      hook(WebAssembly, fn, orig =>
        function (source, ...rest) {
          push(S.wasm, { via: fn, bytes: source && source.byteLength ? source.byteLength : 0, script: where() });
          return orig.call(this, source, ...rest);
        }
      );
    }
    for (const fn of ["instantiateStreaming", "compileStreaming"]) {
      hook(WebAssembly, fn, orig =>
        function (...a) {
          push(S.wasm, { via: fn, bytes: 0, script: where() });
          return orig.apply(this, a);
        }
      );
    }
  }
  if (typeof Worker != "undefined") {
    window.Worker = new Proxy(Worker, {
      construct(target, args, newTarget) {
        const url = String(args[0]);
        push(S.workers, { url: url.slice(0, 300), inline: /^(blob|data):/.test(url), script: where() });
        return Reflect.construct(target, args, newTarget);
      },
    });
  }
  try {
    const d = Object.getOwnPropertyDescriptor(Navigator.prototype, "hardwareConcurrency");
    if (d && d.get) {
      Object.defineProperty(Navigator.prototype, "hardwareConcurrency", {
        configurable: true,
        enumerable: true,
        get() {
          S.hardwareReads++;
          return d.get.call(this);
        },
      });
    }
  } catch {
    // Skip.
  }

  // Other fingerprinting reads.
  if (typeof RTCPeerConnection != "undefined") {
    for (const fn of ["createDataChannel", "createOffer"]) {
      hook(RTCPeerConnection.prototype, fn, orig =>
        function (...a) {
          S.rtc++;
          return orig.apply(this, a);
        }
      );
    }
  }
  if (typeof OfflineAudioContext != "undefined") {
    hook(OfflineAudioContext.prototype, "startRendering", orig =>
      function (...a) {
        S.audio++;
        return orig.apply(this, a);
      }
    );
  }
  hook(Navigator.prototype, "getBattery", orig =>
    function (...a) {
      S.battery++;
      return orig.apply(this, a);
    }
  );

  // Holding the screen: full screen, keyboard and pointer lock, the calls a
  // scareware page makes so the visitor cannot leave. They are counted when
  // the browser grants them, not when the page asks: without a click it
  // refuses full screen. The listeners are the window's first, so no page
  // listener can stop the event before it is counted. A request to show
  // notifications is counted when asked, and a file picker opened by script
  // is how FileFix brings up File Explorer. Every call goes on as the page
  // asked.
  for (const type of ["fullscreenchange", "webkitfullscreenchange"]) {
    window.addEventListener(
      type,
      () => {
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          S.fullscreen++;
        }
      },
      true
    );
  }
  window.addEventListener(
    "pointerlockchange",
    () => {
      if (document.pointerLockElement) {
        S.pointerLock++;
      }
    },
    true
  );
  if (typeof Keyboard != "undefined") {
    hook(Keyboard.prototype, "lock", orig =>
      function (...a) {
        const granted = orig.apply(this, a);
        Promise.resolve(granted).then(
          () => {
            S.keyboardLock++;
          },
          () => {}
        );
        return granted;
      }
    );
  }
  if (typeof Notification != "undefined") {
    hook(Notification, "requestPermission", orig =>
      function (...a) {
        S.notifications++;
        return orig.apply(this, a);
      }
    );
  }
  if (typeof HTMLInputElement != "undefined") {
    for (const fn of ["click", "showPicker"]) {
      hook(HTMLInputElement.prototype, fn, orig =>
        function (...a) {
          try {
            if (String(this.type).toLowerCase() == "file") {
              S.filePicker++;
            }
          } catch {
            // Skip.
          }
          return orig.apply(this, a);
        }
      );
    }
  }

  // Pop-ups, document.write and scripts the page adds to itself.
  hook(window, "open", orig =>
    function (url, ...rest) {
      push(S.opens, { url: String(url ?? "").slice(0, 300), script: where() });
      return orig.call(this, url, ...rest);
    }
  );
  for (const fn of ["write", "writeln"]) {
    hook(Document.prototype, fn, orig =>
      function (...a) {
        const text = a.join("");
        if (/<script/i.test(text)) {
          push(S.writes, { text: text.slice(0, 300), script: where() });
        }
        return orig.apply(this, a);
      }
    );
  }
  const created = new WeakSet();
  hook(Document.prototype, "createElement", orig =>
    function (tag, ...rest) {
      const el = orig.call(this, tag, ...rest);
      try {
        if (String(tag).toLowerCase() == "script") {
          created.add(el);
        }
      } catch {
        // Skip.
      }
      return el;
    }
  );
  try {
    new MutationObserver(records => {
      for (const r of records) {
        for (const n of r.addedNodes) {
          if (n.tagName == "SCRIPT") {
            push(S.dynamicScripts, { src: n.src || "", inline: (n.textContent || "").length, dynamic: created.has(n) });
          }
        }
      }
    }).observe(document, { childList: true, subtree: true });
  } catch {
    // Skip.
  }

  // The crawler never submits a form, and neither does a page it visits.
  document.addEventListener(
    "submit",
    e => {
      e.preventDefault();
      S.submitsBlocked++;
    },
    true
  );
  for (const fn of ["submit", "requestSubmit"]) {
    hook(HTMLFormElement.prototype, fn, () =>
      function () {
        S.submitsBlocked++;
      }
    );
  }
}

export function extractPage(limits) {
  const visible = el => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility != "hidden" && cs.display != "none" && cs.opacity != "0";
  };
  const forms = [...document.forms];
  const resolve = value => {
    try {
      return new URL(value, document.baseURI).href;
    } catch {
      return "";
    }
  };
  const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, limits.maxTextChars);

  const inputs = [...document.querySelectorAll("input,textarea")].slice(0, 200).map(el => ({
    type: (el.type || "text").toLowerCase(),
    name: String(el.name || "").slice(0, 60),
    id: String(el.id || "").slice(0, 60),
    autocomplete: String(el.getAttribute("autocomplete") || "").toLowerCase().slice(0, 40),
    placeholder: String(el.placeholder || "").slice(0, 80),
    visible: visible(el),
    form: el.form ? forms.indexOf(el.form) : -1,
  }));

  const formList = forms.slice(0, 30).map(f => {
    const action = f.getAttribute("action") || "";
    return { action: action.slice(0, 500), resolved: action ? resolve(action) : document.location.href, method: String(f.getAttribute("method") || "get").toLowerCase() };
  });

  const images = [...document.images].slice(0, limits.maxImages).map(img => ({
    src: (img.currentSrc || img.src || "").slice(0, 500),
    alt: String(img.alt || "").slice(0, 120),
    w: img.naturalWidth,
    h: img.naturalHeight,
    visible: visible(img),
  }));
  const icons = [...document.querySelectorAll("link[rel~=icon],link[rel=apple-touch-icon]")].slice(0, 5).map(l => resolve(l.getAttribute("href") || ""));

  const iframes = [...document.querySelectorAll("iframe")].slice(0, 20).map(f => {
    const r = f.getBoundingClientRect();
    return { src: (f.src || "").slice(0, 500), w: Math.round(r.width), h: Math.round(r.height), visible: visible(f), sandboxed: f.hasAttribute("sandbox") };
  });

  const links = [...document.querySelectorAll("a[href]")].slice(0, 300).map(a => ({ href: a.href.slice(0, 500), text: (a.textContent || "").trim().slice(0, 80) }));

  const scripts = [...document.scripts].slice(0, limits.maxScripts).map(s => ({
    src: s.src || "",
    text: s.src ? "" : (s.textContent || "").slice(0, limits.maxScriptChars),
    length: s.src ? 0 : (s.textContent || "").length,
  }));

  const refresh = document.querySelector("meta[http-equiv=refresh i]");

  // Browser-in-the-browser: a box that draws a window with an address in it.
  const urlish = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/\S*)?$/i;
  const bitb = [];
  for (const el of document.querySelectorAll("div,span,p,input,a,small,b,strong")) {
    if (bitb.length >= 5) {
      break;
    }
    const own = el.tagName == "INPUT" ? el.value || "" : [...el.childNodes].filter(n => n.nodeType == 3).map(n => n.textContent).join("").trim();
    if (own.length < 6 || own.length > 120 || !urlish.test(own) || !visible(el)) {
      continue;
    }
    let box = el;
    for (let i = 0; i < 6 && box.parentElement; i++) {
      box = box.parentElement;
      const cs = getComputedStyle(box);
      const r = box.getBoundingClientRect();
      if ((cs.position == "fixed" || cs.position == "absolute") && r.width >= 280 && r.height >= 200 && (parseFloat(cs.borderRadius) >= 4 || cs.boxShadow != "none")) {
        bitb.push({
          text: own.slice(0, 120),
          hasPassword: Boolean(box.querySelector("input[type=password]")),
          hasField: Boolean(box.querySelector("input:not([type=hidden])")),
          hasIframe: Boolean(box.querySelector("iframe")),
        });
        break;
      }
    }
  }

  // Things a person would click to "prove" they are human.
  const clickables = [];
  for (const el of document.querySelectorAll("button,[role=button],a:not([href]),a[href='#'],label,input[type=checkbox],div[onclick],span[onclick]")) {
    if (clickables.length >= 12) {
      break;
    }
    const t = (el.textContent || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 80);
    if (!t || !visible(el)) {
      continue;
    }
    const r = el.getBoundingClientRect();
    clickables.push({ text: t, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), inForm: Boolean(el.closest("form")) });
  }

  return {
    title: String(document.title || "").slice(0, 200),
    lang: document.documentElement.lang || "",
    dir: document.dir || document.documentElement.dir || "",
    text,
    inputs,
    forms: formList,
    images,
    icons,
    iframes,
    links,
    scripts,
    metaRefresh: refresh ? String(refresh.getAttribute("content") || "").slice(0, 300) : "",
    bitb,
    clickables,
  };
}
