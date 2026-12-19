/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// GET /report: the page where a person reports a site, Arabic first and then
// English, and the page that answers a report. A plain HTML form: no script of
// ours runs here. The only script is Cloudflare's Turnstile widget, which fills
// in a hidden field. The content security policy below says exactly that:
// nothing loads except Turnstile's script and frame, one inline style that
// carries this request's nonce, and the form posts back to this address.
//
// The browser's warning page opens it with ?site=<host>: the host only, never
// the address that was visited.

import { bareHost } from "./hosts.mjs";

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** A new nonce for each response. */
export function makeNonce() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

export function csp(nonce) {
  return [
    "default-src 'none'",
    "script-src https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com",
    "connect-src https://challenges.cloudflare.com",
    `style-src 'nonce-${nonce}'`,
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Arabic is written for Arabic readers, not translated word for word; the English stands beside it. */
const both = (ar, en) => `<span lang="ar">${ar}</span><span lang="en" dir="ltr">${en}</span>`;

const style = nonce => `<style nonce="${nonce}">
:root{color-scheme:light dark;--fg:#1b1b1f;--bg:#fff;--mute:#585b63;--line:#c9ccd3;--accent:#a4000f;--field:#f5f6f8}
@media (prefers-color-scheme:dark){:root{--fg:#eceef2;--bg:#18181c;--mute:#a9adb6;--line:#3b3d46;--accent:#ff6b78;--field:#22232a}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:1rem/1.75 "IBM Plex Sans Arabic","Segoe UI",system-ui,-apple-system,Tahoma,sans-serif}
main{max-width:38rem;margin:0 auto;padding:1.5rem 1.25rem 3rem}
h1{font-size:1.6rem;margin:0 0 .5rem}
span[lang=en]{display:block;color:var(--mute);font-size:.95em}
h1 span[lang=en]{font-size:1rem;font-weight:400}
fieldset{border:1px solid var(--line);border-radius:.6rem;margin:1.25rem 0;padding:.5rem 1rem}
legend{font-weight:600;padding:0 .4rem}
fieldset label{display:block;padding:.4rem 0}
label.field{display:block;font-weight:600;margin-top:1rem}
input[type=text]{width:100%;font:inherit;padding:.65rem .8rem;border:1px solid var(--line);border-radius:.5rem;background:var(--field);color:var(--fg);direction:ltr;text-align:start}
input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.hint,.note{color:var(--mute);font-size:.92rem}
.cf-turnstile{margin:1rem 0;min-height:65px}
button{font:inherit;font-weight:600;padding:.7rem 1.4rem;min-height:44px;border:0;border-radius:.5rem;background:var(--accent);color:#fff;cursor:pointer}
[role=alert]{border:1px solid var(--accent);border-radius:.6rem;padding:.75rem 1rem}
footer{margin-top:2rem;font-size:.9rem}
a{color:inherit}
</style>`;

function shell({ nonce, body, siteKey }) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>الإبلاغ عن موقع | Report a site | SShield</title>
${style(nonce)}
${siteKey ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>\n' : ""}</head>
<body>
<main>
${body}
<footer><a href="https://github.com/SaqrCorp/SShield-Extended" rel="noreferrer noopener">${both("الشيفرة مفتوحة المصدر", "Open source")}</a></footer>
</main>
</body>
</html>
`;
}

/**
 * @param {{siteKey?: string, site?: string | null, nonce: string}} options `site` is the ?site= value: used only if it is a bare host.
 */
export function renderForm({ siteKey = "", site = null, nonce }) {
  const host = bareHost(site ?? "");
  if (!siteKey) {
    return shell({ nonce, siteKey, body: `<h1>${both("الإبلاغ عن موقع", "Report a site")}</h1>\n<p role="alert">${both("خدمة البلاغات غير جاهزة بعد. حاول لاحقًا.", "Reporting is not ready yet. Please try again later.")}</p>` });
  }
  return shell({
    nonce,
    siteKey,
    body: `<h1>${both("الإبلاغ عن موقع", "Report a site")}</h1>
<p>${both(
      "إن وجدت موقعًا يخدع الناس أو يسرق بياناتهم فأخبرنا ليفحصه زاحف SShield. وإن ظهر تحذير على موقع تعرف أنه سليم فأخبرنا ليراجعه شخص.",
      "If a site tricks people or steals their details, tell us and SShield's crawler will look at it. If a warning appeared on a site you know is safe, tell us and a person will review it."
    )}</p>
<form method="post" action="/report">
<fieldset>
<legend>${both("ما الذي تريد إبلاغنا به؟", "What do you want to tell us?")}</legend>
<label><input type="radio" name="reason" value="dangerous"${host ? "" : " checked"}> ${both("هذا الموقع خطر", "This site is dangerous")}</label>
<label><input type="radio" name="reason" value="mistake"${host ? " checked" : ""}> ${both("هذا الموقع سليم والتحذير خاطئ", "This site is safe and the warning is a mistake")}</label>
</fieldset>
<label class="field" for="host">${both("اسم الموقع فقط", "The site's name only")}</label>
<input id="host" name="host" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="example.com" maxlength="253" required pattern="[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+\\.?" value="${host ? esc(host) : ""}">
<p class="hint">${both("اكتب الاسم مثل example.com، بلا https ولا مسار ولا ما يلي علامة الاستفهام.", "Write the name like example.com, with no https, no path and nothing after a question mark.")}</p>
<div class="cf-turnstile" data-sitekey="${esc(siteKey)}" data-action="report" data-theme="auto" data-language="auto"></div>
<noscript><p role="alert">${both("يحتاج التحقق من أنك شخص حقيقي إلى جافاسكربت. فعّله ثم أعد تحميل الصفحة.", "The check that you are a person needs JavaScript. Turn it on and reload the page.")}</p></noscript>
<button type="submit">${both("إرسال البلاغ", "Send the report")}</button>
</form>
<p class="note">${both(
      "نحتفظ بالموقع ونوع البلاغ وتاريخه فقط. أما عنوانك على الإنترنت فنحفظه مشفّرًا بمفتاح سرّي لمدة يومين تقريبًا لنمنع الإساءة، ثم نحذفه. لا يغيّر البلاغ القائمة وحده: يفحص الزاحف الموقع بنفسه، ويراجع شخص بلاغات الخطأ.",
      "We keep only the site, the kind of report and the date. Your internet address is kept only as a salted hash for about two days, to stop abuse, then deleted. A report does not change the list by itself: the crawler checks the site on its own, and a person reads mistake reports."
    )}</p>`,
  });
}

const MESSAGES = {
  ok_dangerous: ["شكرًا، استلمنا البلاغ. سيفحص الزاحف الموقع قريبًا.", "Thank you, we have the report. The crawler will look at the site soon."],
  ok_mistake: ["شكرًا، استلمنا البلاغ وسيراجعه شخص. لا يُرفع الحظر تلقائيًا.", "Thank you, we have the report and a person will review it. Nothing is unblocked automatically."],
  host_only: ["اكتب اسم الموقع فقط، مثل example.com، بلا مسار ولا استفهام.", "Write the site's name only, like example.com, with no path or question mark."],
  host_not_public: ["تعذّر فحص عنوان هذا الموقع. تأكد من اسمه وأعد المحاولة.", "We could not check this site's address. Check the name and try again."],
  reason: ["اختر نوع البلاغ.", "Choose the kind of report."],
  turnstile: ["تعذّر التحقق من أنك شخص حقيقي. ارجع وأعد المحاولة.", "We could not check that you are a person. Go back and try again."],
  address_limit: ["وصلت إلى الحد اليومي من البلاغات. جرّب غدًا.", "You have reached today's limit of reports. Please try again tomorrow."],
  day_limit: ["استقبلنا اليوم أقصى عدد من البلاغات. جرّب غدًا.", "We have reached today's limit of reports. Please try again tomorrow."],
  not_configured: ["خدمة البلاغات غير جاهزة بعد.", "Reporting is not ready yet."],
  origin: ["لم يُقبل البلاغ من هذه الصفحة.", "The report was not accepted from this page."],
  other: ["حدث خطأ. أعد المحاولة بعد قليل.", "Something went wrong. Please try again in a moment."],
};

export function messageFor(key) {
  return MESSAGES[key] ?? MESSAGES.other;
}

/** The page that answers a form post. */
export function renderResult({ key, ok, nonce }) {
  const [ar, en] = messageFor(key);
  return shell({
    nonce,
    siteKey: "",
    body: `<h1>${ok ? both("تم", "Done") : both("لم يتم الإرسال", "Not sent")}</h1>\n<p${ok ? "" : ' role="alert"'}>${both(ar, en)}</p>\n${ok ? "" : `<p><a href="/report">${both("العودة إلى النموذج", "Back to the form")}</a></p>`}`,
  });
}
