# 0. What the file types are

[← Index](README.md)

Everything else in this set assumes you program. This page does not. It explains what
`.html`, `.js` and `.sh` are, using this repository's own files, for someone who has
never written any of them.

## The one thing to know first

All three are plain text. If you opened `oahu/ui.js` in Notepad you would see letters
and punctuation, the same as a shopping list. Nothing in this project is a compiled or
binary file that a person cannot read, and nothing is encrypted or packed.

So the three letters after the dot do not *do* anything. They are a label saying what
kind of text is inside, the way `Minutes.docx` and `Minutes.jpg` tell you what to expect
before you open either one.

## `.html` is what is on the page

HTML is a way of writing a document that marks up what each part **is**: this is a
heading, this is a paragraph, this is a button, this is a box for the map to be drawn
in. It is the nouns. It describes the page's furniture and where it sits, and nothing
else.

This project has two.

| File | What is in it |
| --- | --- |
| `oahu/head.html` | The settings a browser needs before it draws anything: the fonts, the colours, the page title. 27 lines. |
| `oahu/body.html` | The furniture itself: the canvas the island is drawn on, the side panel, the legend, the dialog boxes, the controls that stand on the map. 296 lines. |

A browser opens an HTML file and shows it. Of the three types on this page, it is the
only one a browser knows how to open.

## `.js` is what the page does

JavaScript is the instructions. Where HTML says "there is a box here", JavaScript says
"when somebody clicks that box, work out what they clicked on, recalculate the power
flow, and redraw the island". It is the verbs, and it is where all the arithmetic lives.

This project has four, doing quite different jobs.

| File | What it does |
| --- | --- |
| `oahu/engine.js` | The physics. Solves the power flow, decides which lines overheat, works out what goes dark. It never draws anything and never touches the screen, which is deliberate: that is why the checks in `oahu/tests/` can run it with no browser at all. 507 lines. |
| `oahu/ui.js` | Everything you see and touch. Draws the island, moves the camera, runs the nine-step lesson, handles clicks. 1,223 lines. |
| `oahu/data.js` | Not instructions at all. The numbers: 37 buses, 89 lines, and the case's own solved answer to check against. Written in JavaScript's notation so the browser can read it without fetching anything. Generated, never hand-edited. |
| `oahu/terrain.js` | The same, for the shape of the ground: a 221 by 145 grid of heights. Generated. |

JavaScript runs inside the browser, while a person is looking at the page.

## `.sh` is a list of chores for the computer

A shell script is a saved sequence of the commands you would otherwise type one at a
time into a terminal window. "sh" is the name of the program that reads them, and it is
the plainest such program there is, which is why `oahu/build.sh` is described elsewhere
as POSIX `sh`: POSIX is the portable standard, so the script avoids anything that only
one brand of terminal understands.

`oahu/build.sh` is five lines and does one job. It takes `head.html`, `body.html`,
`data.js`, `terrain.js`, `engine.js` and `ui.js`, pastes them end to end in that exact
order, and writes the result into a single file called `index.html`. That is all. The
word for pasting files end to end is "concatenate", which is what the command `cat` is
short for.

The important difference: a shell script runs on **your** machine, by you, before
anybody opens the page. It is a chore done in the workshop. No reader ever runs it, and
a browser would not know what to do with it.

## How the three fit together

Six small files are easier to work on than one enormous one, so the page is written as
six. Then `build.sh` glues them into `oahu/index.html`, a single self-contained file of
about 189 KB that holds the furniture, the physics, the drawing, the map of Oahu and all
the numbers, with nothing left outside it.

Someone can email that one file to a friend, or open it from a USB stick on a plane, and
it works. There is no server, no installation, and nothing downloaded while it runs.
That is unusual, and it is the reason the project is built this way.

You can check all of this in about ten seconds. Open `oahu/index.html` in Notepad
instead of a browser: the HTML furniture is at the top, and a vast block of JavaScript
sits below it.

## The others in the folder

| Type | What it is | Here |
| --- | --- | --- |
| `.py` | Python, another language for instructions. Used for the tools that run once in the workshop, never in the browser. | `oahu/tools/prep_pw.py` reads the PowerWorld case; `oahu/tools/mkterrain.py` turns elevation tiles into the height grid; `oahu/tools/mkdata.py` writes `data.js`. |
| `.json` | A plain way of writing structured data, readable by both people and programs. | `oahu/tools/case.json`, the staging post between `prep_pw.py` and `mkdata.py`. |
| `.md` | Markdown: text with a few simple conventions for headings, lists and tables. | `README.md`, `CLAUDE.md`, `CHANGELOG.md` and every file in `docs/`, including this one. |
| `.AUX` | PowerWorld's own text format for a power system case. Not a programming language, just data. | `data/Hawaii_20261130/Hawaii_20261130.AUX`, the source of every electrical number in the project. |

## Where to go next

[ARCHITECTURE.md](../ARCHITECTURE.md) in the repository root is the long account of how
`oahu/` works, also written for someone who has never programmed, but about the power
system and the program rather than about file types.
