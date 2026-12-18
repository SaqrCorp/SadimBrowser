// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The update log's two enhancements. Without this script every step shows
// as a list and nothing else changes.

// A version as route.js passes it on: 153.9.0.1, beta 153.9.0.1b2, or a platform version such as 153.9.0.
const VERSION = /^\d+(\.\d+){1,3}(b\d+)?$/;

// The version the reader came from: Sadim fills it in the address it opens
// after an update (%OLD_VERSION%, patches/0032, docs/RELEASE_ENGINEERING.md).
function showUpdatedFrom() {
  const note = document.querySelector("[data-updated-from]");
  const from = new URLSearchParams(location.search).get("from");
  if (!note || !from || !VERSION.test(from)) return;
  note.textContent = note.dataset.template.replace("{from}", from);
  note.hidden = false;
}

// One step at a time with Back and Next; Show all returns to the list.
function pageSteps(root) {
  const steps = [...root.querySelectorAll(".step")];
  const controls = root.querySelector(".controls");
  if (steps.length < 2 || !controls) return;
  const back = controls.querySelector("[data-back]");
  const next = controls.querySelector("[data-next]");
  const count = controls.querySelector("[data-count]");
  let index = 0;

  const show = (i, focus) => {
    index = i;
    steps.forEach((step, k) => {
      step.hidden = k !== i;
    });
    // In the page's digits: Arabic-Indic on Arabic pages (owner, 2026-12-15).
    const digits = new Intl.NumberFormat(document.documentElement.lang === "ar" ? "ar-EG-u-nu-arab" : "en-GB");
    count.textContent = root.dataset.stepOf
      .replace("{n}", digits.format(i + 1))
      .replace("{total}", digits.format(steps.length));
    back.disabled = i === 0;
    next.disabled = i === steps.length - 1;
    if (focus) steps[i].querySelector("h2").focus();
  };

  back.addEventListener("click", () => show(index - 1, true));
  next.addEventListener("click", () => show(index + 1, true));
  controls.querySelector("[data-all]").addEventListener("click", () => {
    steps.forEach((step) => {
      step.hidden = false;
    });
    controls.hidden = true;
    steps[0].querySelector("h2").focus();
  });
  root.addEventListener("keydown", (event) => {
    if (controls.hidden || event.target.closest("a")) return;
    const forward = document.dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const backward = document.dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    if (event.key === forward && index < steps.length - 1) show(index + 1, true);
    else if (event.key === backward && index > 0) show(index - 1, true);
    else return;
    event.preventDefault();
  });

  controls.hidden = false;
  show(0, false);
}

showUpdatedFrom();
document.querySelectorAll("[data-walkthrough]").forEach(pageSteps);
