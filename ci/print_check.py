#!/usr/bin/env python3
"""Print Arabic to PDF with the built browser and bring the PDFs back.

Two documents go through Gecko's print path, not the preview:

  1. an Arabic article page (RTL, diacritics, mixed Latin and Arabic-Indic digits,
     a table, a list, punctuation at line ends) - this tests shaping, direction and
     the font the build installs (patches/0136);
  2. an Arabic PDF, opened in the browser's own PDF viewer and printed again -
     this tests pdf.js's print path for Arabic, which is the path a PDF form takes.

Each PDF is rendered to PNG here, with poppler, so the evidence travels with the
file and nobody has to trust a page count. pdffonts lists what was actually
embedded: a document that silently fell back to another font shows up there.

The manifest records, per document: the command, its exit code, the page count,
the fonts, whether any page came out blank, and the files to look at.
"""
import json
import os
import shutil
import signal
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
FIXTURES = HERE / "fixtures"
OUT = Path(os.environ.get("RESULTS", HERE.parent / "results" / "print"))


def run(cmd, timeout=240, **kw):
    print(f"+ {' '.join(str(c) for c in cmd)}", flush=True)
    try:
        return subprocess.run([str(c) for c in cmd], capture_output=True, text=True,
                              timeout=timeout, **kw)
    except subprocess.TimeoutExpired as e:
        # A print that never returns is a finding, not a reason to hang the job.
        print(f"TIMEOUT after {timeout}s: {' '.join(str(c) for c in cmd)}", flush=True)
        out = subprocess.CompletedProcess(cmd, 124,
                                          (e.stdout or b"").decode() if isinstance(e.stdout, bytes) else (e.stdout or ""),
                                          f"timed out after {timeout}s")
        return out


def fonts(pdf):
    r = run(["pdffonts", pdf])
    print(r.stdout, flush=True)
    names = []
    for line in r.stdout.splitlines()[2:]:
        parts = line.split()
        if parts:
            names.append(parts[0])
    return names


def pages(pdf):
    r = run(["pdfinfo", pdf])
    for line in r.stdout.splitlines():
        if line.startswith("Pages:"):
            return int(line.split()[1])
    return 0


def render(pdf, stem):
    """Every page to PNG, and the mean ink of each so a blank page is a fact, not a guess."""
    run(["pdftoppm", "-r", "110", "-png", pdf, str(OUT / stem)])
    shots = sorted(OUT.glob(f"{stem}-*.png"))
    ink = []
    for shot in shots:
        # A page of nothing but paper has a mean near 255; text drags it down.
        r = run(["identify", "-format", "%[fx:mean]", str(shot)])
        try:
            ink.append(round(float(r.stdout.strip()), 4))
        except ValueError:
            ink.append(None)
    return [s.name for s in shots], ink



# --- the Arabic interface, which needs a window and not just a page -------------

def ui_shots(binary, out):
    """Launch the build in Arabic and photograph the window, not the page.

    A headless screenshot is the page alone, with no chrome, and the chrome is
    what this is about: the sidebar, the toolbar, the new tab's own furniture.
    So this starts a virtual display with a window manager, launches the build
    with --ui-locale ar, and takes the root window.
    """
    import time

    display = ":99"
    env = dict(os.environ, DISPLAY=display)
    shots = []

    langpacks = sorted(str(p.relative_to(Path(binary).parents[1]))
                       for p in Path(binary).parents[1].glob("browser/extensions/langpack-*"))
    print("language packs in the build:", langpacks, flush=True)

    procs = []
    try:
        procs.append(subprocess.Popen(["Xvfb", display, "-screen", "0", "1440x900x24", "-nolisten", "tcp"],
                                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        time.sleep(2)
        procs.append(subprocess.Popen(["openbox"], env=env,
                                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        time.sleep(2)

        for name, url in (("ar-newtab", "about:newtab"),
                          ("ar-settings-privacy", "about:preferences#privacy"),
                          ("ar-error", "https://this-host-does-not-resolve.invalid/")):
            prof = profile(f"/tmp/window-profile-{name}")
            proc = subprocess.Popen([binary, "--ui-locale", "ar", "--no-remote",
                                     "-profile", str(prof), url], env=env,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                    start_new_session=True)
            procs.append(proc)
            time.sleep(12)
            target = out / f"{name}-ar.png"
            r = run(["import", "-window", "root", str(target)], env=env)
            if r.returncode != 0:
                print(r.stderr[-800:], flush=True)
            if target.exists():
                shots.append(target.name)
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
            except ProcessLookupError:
                pass
            try:
                proc.wait(timeout=15)
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
                except ProcessLookupError:
                    pass
            time.sleep(1)
    finally:
        for proc in reversed(procs):
            if proc.poll() is None:
                proc.terminate()
        time.sleep(1)
        for proc in reversed(procs):
            if proc.poll() is None:
                proc.kill()
    return langpacks, shots


PROFILE_PREFS = """\
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);
user_pref("browser.aboutConfig.showWarning", false);
user_pref("browser.sadim.welcome.seen", true);
user_pref("browser.sadim.firstRun.seen", true);
"""



def browser(binary, args, name, timeout=180, env=None):
    """Run the browser with its output in a file, in its own process group.

    subprocess.run with capture_output can hang for ever even after its timeout has fired: Firefox's child processes
    inherit the pipe, so killing the parent leaves the read end open and communicate() never returns. That is exactly
    how the first two attempts sat in this step for half an hour. A file, and a process group to kill, are what make
    the timeout real.
    """
    log = OUT / f"{name}.log.txt"
    with open(log, "wb") as out:
        proc = subprocess.Popen([binary, *args], stdout=out, stderr=subprocess.STDOUT,
                                start_new_session=True, env=env)
        try:
            proc.wait(timeout=timeout)
            code = proc.returncode
        except subprocess.TimeoutExpired:
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
            except ProcessLookupError:
                pass
            try:
                proc.wait(timeout=30)
            except subprocess.TimeoutExpired:
                pass
            code = 124
    return code, log


def log_tail(log, lines=40):
    try:
        return "\n".join(log.read_text(errors="replace").splitlines()[-lines:])
    except OSError:
        return ""


def profile(path):
    """A profile that is already past the welcome screens, so a print prints."""
    p = Path(path)
    shutil.rmtree(p, ignore_errors=True)
    p.mkdir(parents=True)
    (p / "user.js").write_text(PROFILE_PREFS)
    return p


def print_document(binary, url, target, name):
    prof = profile(f"/tmp/print-profile-{name}")
    code, log = browser(binary, ["--headless", "--no-remote", "-profile", str(prof),
                                 "--print-to-pdf", str(target), url], name, timeout=180)
    print(f"{name}: exit {code}, log {log.name}", flush=True)
    print(log_tail(log), flush=True)
    return code, log


def main():
    binary = os.environ.get("SADIM_BIN")
    if not binary or not Path(binary).exists():
        sys.exit("SADIM_BIN is not set or does not exist")
    OUT.mkdir(parents=True, exist_ok=True)

    print(run([binary, "--version"]).stdout, flush=True)
    print("Arabic fonts the runner can see:", flush=True)
    print(run(["fc-list", ":lang=ar", "family"]).stdout, flush=True)

    manifest = {"binary": binary, "documents": []}

    article = OUT / "ar-article.pdf"
    r = print_document(binary, FIXTURES.joinpath("ar-article.html").as_uri(), article, "article")

    form = OUT / "ar-form-printed.pdf"
    r2 = print_document(binary, FIXTURES.joinpath("ar-form.pdf").as_uri(), form, "pdf-form")

    for name, pdf, result in (("article", article, r), ("pdf-form", form, r2)):
        code, log = result
        entry = {"document": name, "file": None, "exit": code}
        if pdf.exists():
            entry["file"] = pdf.name
            entry["bytes"] = pdf.stat().st_size
            entry["pages"] = pages(pdf)
            entry["fonts"] = fonts(pdf)
            entry["png"], entry["ink"] = render(pdf, name)
        else:
            entry["error"] = "no PDF was written"
            entry["log"] = log.name
            entry["log_tail"] = log_tail(log)
        manifest["documents"].append(entry)
        (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
        print(json.dumps(entry, indent=1, ensure_ascii=False), flush=True)

    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    print(json.dumps(manifest, indent=1, ensure_ascii=False), flush=True)

    if os.environ.get("ARABIC_UI", "1") == "1":
        langpacks, shots = ui_shots(binary, OUT)
        manifest["arabic_ui"] = {"language_packs": langpacks, "screenshots": shots}
        print(json.dumps(manifest["arabic_ui"], indent=1), flush=True)
        (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))

    missing = [d["document"] for d in manifest["documents"] if not d.get("file")]
    if missing:
        sys.exit(f"no PDF for: {', '.join(missing)}")


if __name__ == "__main__":
    main()
