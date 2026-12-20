// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

/**
 * Just enough of Firefox for the Arc import modules to run in Node 24:
 * `resource:///` and `moz-src:///` imports resolve to arcimport/, tabs/ or to
 * the stubs in stubs/, lazy getters read `stubs`, and IOUtils, PathUtils,
 * Services and Localization are small stand-ins over Node's fs and the
 * en-US Fluent file.
 */

import { registerHooks } from "node:module";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const arcimport = path.dirname(here);

const kMap = {
  "resource:///modules/MigrationUtils.sys.mjs": path.join(here, "stubs", "MigrationUtils.sys.mjs"),
  "resource:///modules/ChromeProfileMigrator.sys.mjs": path.join(here, "stubs", "ChromeProfileMigrator.sys.mjs"),
};
const kMozSrc = "moz-src:///browser/components/migration/sadim/";
const kTabsSrc = "moz-src:///browser/components/sadimtabs/";

registerHooks({
  resolve(specifier, context, next) {
    if (kMap[specifier]) {
      return { url: pathToFileURL(kMap[specifier]).href, shortCircuit: true };
    }
    if (specifier.startsWith(kMozSrc)) {
      return { url: pathToFileURL(path.join(arcimport, specifier.slice(kMozSrc.length))).href, shortCircuit: true };
    }
    if (specifier.startsWith(kTabsSrc)) {
      const tabs = path.join(path.dirname(arcimport), "tabs");
      return { url: pathToFileURL(path.join(tabs, specifier.slice(kTabsSrc.length))).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

/** Lazy module getters (`lazy.X`) read Firefox's modules from here; tests fill it. */
export const stubs = {};
/**
 * Sadim's own modules, by URL, as tests imported them. A getter for one of
 * them reads the export of its name, as Firefox does, so a module without that
 * export fails here too.
 */
export const modules = new Map();
export const prefs = new Map();
export const observers = new Map();

function exportOf(url, name) {
  if (!modules.has(url)) {
    throw new Error(`test did not import ${url}`);
  }
  if (!(name in modules.get(url))) {
    throw new Error(`${url} has no export named ${name}`);
  }
  return modules.get(url)[name];
}

globalThis.ChromeUtils = {
  defineESModuleGetters(target, getters) {
    for (const [name, url] of Object.entries(getters)) {
      Object.defineProperty(target, name, {
        get: () => (url.startsWith(kMozSrc) ? exportOf(url, name) : stubs[name]),
        configurable: true,
      });
    }
  },
  defineLazyGetter(target, name, make) {
    Object.defineProperty(target, name, { get: () => stubs[name] ?? make(), configurable: true });
  },
};

if (!URL.isInstance) {
  URL.isInstance = value => value instanceof URL;
}

class NotFoundError extends Error {
  name = "NotFoundError";
}

globalThis.IOUtils = {
  async readJSON(file) {
    let text;
    try {
      text = await fs.readFile(file, "utf8");
    } catch (ex) {
      throw ex.code === "ENOENT" ? new NotFoundError(file) : ex;
    }
    return JSON.parse(text);
  },
  async exists(file) {
    return fs.access(file).then(() => true, () => false);
  },
  async stat(file) {
    const info = await fs.stat(file);
    return { lastModified: info.mtimeMs };
  },
};

globalThis.PathUtils = {
  join: (...parts) => path.join(...parts),
  parent: file => path.dirname(file),
};

globalThis.Services = {
  prefs: {
    getBoolPref: (name, fallback) => (prefs.has(name) ? prefs.get(name) : fallback),
    setBoolPref: (name, value) => prefs.set(name, value),
    getStringPref: (name, fallback) => (prefs.has(name) ? prefs.get(name) : fallback),
    getIntPref: (name, fallback) => (prefs.has(name) ? prefs.get(name) : fallback),
  },
  io: {
    newURI(url) {
      const parsed = new URL(url);
      return { scheme: parsed.protocol.replace(/:$/, ""), spec: parsed.href };
    },
  },
  scriptSecurityManager: {
    getSystemPrincipal: () => ({ isSystemPrincipal: true }),
    createContentPrincipal: (uri, attrs) => ({ isContentPrincipal: true, scheme: uri.scheme, spec: uri.spec, userContextId: attrs?.userContextId }),
  },
  obs: {
    addObserver(fn, topic) {
      observers.set(topic, fn);
    },
    removeObserver(fn, topic) {
      if (observers.get(topic) === fn) {
        observers.delete(topic);
      }
    },
  },
};

/**
 * Reads the message ids of a Fluent file. A one-line message keeps its text;
 * a message with plurals (null) formats as its id and arguments, so tests
 * can check which message and counts code asked for.
 */
export async function readFtl(locale) {
  const text = await fs.readFile(path.join(arcimport, "locales", locale, "arc-import.ftl"), "utf8");
  const messages = new Map();
  for (const line of text.split("\n")) {
    const match = /^([a-z][a-z0-9-]*) =(?: (.*))?$/.exec(line);
    if (match) {
      messages.set(match[1], match[2] ?? null);
    }
  }
  return messages;
}

export const l10nState = { locale: "en-US" };

globalThis.Localization = class {
  constructor(resources) {
    this.resources = resources;
  }
  async formatValue(id, args = {}) {
    const messages = await readFtl(l10nState.locale);
    if (!messages.has(id)) {
      throw new Error(`missing Fluent message ${id}`);
    }
    const pattern = messages.get(id);
    if (pattern === null) {
      return `${id} ${JSON.stringify(args)}`;
    }
    return pattern.replace(/\{ \$(\w+) \}/g, (_, name) => String(args[name]));
  }
};
