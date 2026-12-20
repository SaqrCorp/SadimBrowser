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
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
FIXTURES = HERE / "fixtures"
OUT = Path(os.environ.get("RESULTS", HERE.parent / "results" / "print"))


def run(cmd, **kw):
    print(f"+ {' '.join(str(c) for c in cmd)}", flush=True)
    return subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)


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
    r = run([binary, "--headless", "--print-to-pdf", article,
             FIXTURES.joinpath("ar-article.html").as_uri()])
    print(r.stdout, flush=True)
    print(r.stderr[-4000:], flush=True)

    form = OUT / "ar-form-printed.pdf"
    r2 = run([binary, "--headless", "--print-to-pdf", form,
              FIXTURES.joinpath("ar-form.pdf").as_uri()])
    print(r2.stdout, flush=True)
    print(r2.stderr[-4000:], flush=True)

    for name, pdf, result in (("article", article, r), ("pdf-form", form, r2)):
        entry = {"document": name, "file": None, "exit": result.returncode}
        if pdf.exists():
            entry["file"] = pdf.name
            entry["bytes"] = pdf.stat().st_size
            entry["pages"] = pages(pdf)
            entry["fonts"] = fonts(pdf)
            entry["png"], entry["ink"] = render(pdf, name)
        else:
            entry["error"] = "no PDF was written"
            entry["stderr_tail"] = result.stderr[-1500:]
        manifest["documents"].append(entry)

    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    print(json.dumps(manifest, indent=1, ensure_ascii=False), flush=True)

    missing = [d["document"] for d in manifest["documents"] if not d.get("file")]
    if missing:
        sys.exit(f"no PDF for: {', '.join(missing)}")


if __name__ == "__main__":
    main()
