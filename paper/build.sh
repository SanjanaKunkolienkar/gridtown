#!/bin/sh
# Build a paper in this directory. POSIX sh: run it with the Bash tool, not
# PowerShell.
#
#   sh paper/build.sh              # main.tex   -> paper/main.pdf
#   sh paper/build.sh simulator    # simulator.tex -> paper/simulator.pdf
#
# Needs pdflatex and bibtex (TeX Live). Intermediate files are left in place so
# a rerun is fast; delete paper/*.aux paper/*.bbl paper/*.blg if the
# bibliography goes stale.
set -e
cd "$(dirname "$0")"
DOC="${1:-main}"
DOC="${DOC%.tex}"
pdflatex -interaction=nonstopmode -halt-on-error "$DOC.tex" >/dev/null
bibtex "$DOC" >/dev/null
pdflatex -interaction=nonstopmode -halt-on-error "$DOC.tex" >/dev/null
pdflatex -interaction=nonstopmode -halt-on-error "$DOC.tex" | tail -5
echo "wrote $(pwd)/$DOC.pdf"
