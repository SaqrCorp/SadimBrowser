// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/**
 * An answer split into paragraphs and fenced code blocks. The panel puts each one in an element as text, never
 * as HTML, so nothing in an answer can become markup or script.
 */
export function segments(text) {
  const out = [];
  const parts = String(text ?? '').split(/^```[^\n]*\n?/m);
  parts.forEach((part, index) => {
    if (index % 2 === 1) {
      out.push({ kind: 'code', text: part.replace(/\n$/, '') });
      return;
    }
    for (const paragraph of part.split(/\n{2,}/)) {
      const trimmed = paragraph.trim();
      if (trimmed) out.push({ kind: 'p', text: trimmed });
    }
  });
  return out;
}

/** The language the panel speaks: Arabic when the browser's interface is Arabic, else English. */
export function panelLocale(uiLanguage) {
  return String(uiLanguage ?? '').toLowerCase().startsWith('ar') ? 'ar' : 'en';
}
