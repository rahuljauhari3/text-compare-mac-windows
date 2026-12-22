import {
  EditorView,
  Decoration,
  WidgetType,
  keymap,
  lineNumbers,
  placeholder,
} from "@codemirror/view";
import { StateEffect, StateField, Compartment } from "@codemirror/state";
import { history, historyKeymap, defaultKeymap } from "@codemirror/commands";
import { syntaxHighlighting, HighlightStyle } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { python } from "@codemirror/lang-python";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import {
  createIcons,
  Columns2,
  Rows2,
  Keyboard,
  ListFilter,
  ChevronUp,
  ChevronDown,
  FolderOpen,
  Copy,
  Trash2,
  ArrowLeftRight,
} from "lucide";
import { lines } from "./engine";
const $ = (s) => document.querySelector(s);
const review = $("#review"),
  map = $("#map"),
  statusEl = $("#status");
const system = matchMedia("(prefers-color-scheme:dark)");
function theme() {
  const mode = $("#themeMode").value;
  document.documentElement.dataset.theme =
    mode === "system" ? (system.matches ? "dark" : "light") : mode;
  draw();
}
let groups = [],
  active = -1,
  unified = false,
  only = false,
  timer,
  worker,
  notice,
  ready = false;
const compact = new URLSearchParams(location.search).has("quick");
document.body.classList.toggle("compact", compact);
const panes = [];
function notify(s) {
  clearTimeout(notice);
  $("#toast").textContent = s;
  $("#toast").hidden = false;
  notice = setTimeout(() => ($("#toast").hidden = true), 3000);
}
const decorate = StateEffect.define();
const field = StateField.define({
  create: () => Decoration.none,
  update(value, tr) {
    return (
      tr.effects.find((e) => e.is(decorate))?.value ??
      (tr.docChanged ? Decoration.none : value)
    );
  },
  provide: (f) => EditorView.decorations.from(f),
});
class Gap extends WidgetType {
  constructor(n) {
    super();
    this.n = n;
  }
  get estimatedHeight() {
    return this.n * 23;
  }
  toDOM() {
    const el = document.createElement("div");
    el.className = "pad";
    el.style.height = this.estimatedHeight + "px";
    return el;
  }
}
const colors = HighlightStyle.define([
  { tag: [tags.keyword, tags.bool, tags.number], color: "var(--accent)" },
  { tag: tags.string, color: "var(--green)" },
  { tag: tags.comment, color: "var(--muted)", fontStyle: "italic" },
  { tag: tags.propertyName, color: "var(--amber)" },
]);
function language(name) {
  const ext = name.split(".").at(-1).toLowerCase();
  const languages = {
    js: javascript,
    jsx: () => javascript({ jsx: true }),
    ts: () => javascript({ typescript: true }),
    tsx: () => javascript({ typescript: true, jsx: true }),
    css,
    html,
    json,
    py: python,
  };
  return Object.hasOwn(languages, ext) ? languages[ext]() : [];
}
function load(p, text, name = "") {
  review.hidden = true;
  unified = only = false;
  panes.forEach((x) => (x.view.dom.inert = false));
  p.name = name;
  p.el.querySelector(".file").textContent = name || "Text";
  p.view.dispatch({
    changes: { from: 0, to: p.view.state.doc.length, insert: text },
    selection: { anchor: 0 },
    effects: p.lang.reconfigure(language(name)),
    scrollIntoView: true,
  });
  p.view.focus();
  schedule();
}
async function openFile(p, file) {
  try {
    let result;
    if (file) {
      if (file.size > 16 * 1024 * 1024)
        throw Error("Choose a file up to 16 MB.");
      result = {
        name: file.name,
        text: new TextDecoder("utf-8", { fatal: true }).decode(
          await file.arrayBuffer(),
        ),
      };
    } else result = await window.api.openFile();
    if (!result) return;
    if (result.error || result.text.includes("\0"))
      throw Error(result.error || "Please select a UTF-8 text file.");
    load(p, result.text, result.name);
  } catch (e) {
    notify(e.message);
  }
}
for (const [side, label] of ["Original", "Modified"].entries()) {
  const el = $("template").content.firstElementChild.cloneNode(true);
  $("main").insertBefore(el, $("#swap"));
  el.querySelector("strong").textContent = label;
  el.querySelector(".file").textContent = "Text";
  const p = { el, name: "", lang: new Compartment() };
  panes.push(p);
  const parent = el.querySelector(".editor");
  p.view = new EditorView({
    parent,
    extensions: [
      lineNumbers(),
      history(),
      keymap.of([...historyKeymap, ...defaultKeymap]),
      field,
      p.lang.of([]),
      syntaxHighlighting(colors),
      placeholder("Paste, type or drop a file here…"),
      EditorView.contentAttributes.of({ "aria-label": label }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) schedule();
      }),
    ],
  });
  el.querySelector(".open").onclick = () => openFile(p);
  el.querySelector(".copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(p.view.state.doc.toString());
      notify(label + " copied");
    } catch {
      notify("Copy failed");
    }
  };
  el.querySelector(".clear").onclick = () => load(p, "");
  for (const event of ["dragover", "dragleave", "drop"])
    parent.addEventListener(
      event,
      (e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        parent.classList.toggle("drag", event === "dragover");
        if (event === "drop" && e.dataTransfer.files[0])
          openFile(p, e.dataTransfer.files[0]);
      },
      true,
    );
  p.view.scrollDOM.addEventListener("scroll", () => {
    const other = panes[1 - side].view.scrollDOM;
    if (ready && Math.abs(other.scrollTop - p.view.scrollDOM.scrollTop) > 1)
      other.scrollTop = p.view.scrollDOM.scrollTop;
  });
}
createIcons({
  icons: {
    Columns2,
    Rows2,
    Keyboard,
    ListFilter,
    ChevronUp,
    ChevronDown,
    FolderOpen,
    Copy,
    Trash2,
    ArrowLeftRight,
  },
});
const texts = () => panes.map((p) => p.view.state.doc.toString());
function highlight(p, s) {
  const doc = p.view.state.doc,
    ranges = [];
  for (const g of groups) {
    const start = g.start[s],
      n = g.size[s];
    for (let i = 0; i < n; i++) {
      const line = doc.line(start + i + 1);
      ranges.push(
        Decoration.line({ class: s ? "ins" : "del" }).range(line.from),
      );
      for (const [a, b] of g.marks[i]?.[s] || [])
        ranges.push(
          Decoration.mark({ class: "mark" }).range(
            line.from + a,
            line.from + b,
          ),
        );
    }
    const gap = g.size[1 - s] - n;
    if (gap > 0 && doc.length) {
      const end = start + n,
        after = end >= doc.lines;
      ranges.push(
        Decoration.widget({
          widget: new Gap(gap),
          block: true,
          side: after ? 1 : -1,
        }).range(after ? doc.length : doc.line(end + 1).from),
      );
    }
  }
  p.view.dispatch({ effects: decorate.of(Decoration.set(ranges, true)) });
}
function schedule() {
  ready = false;
  clearTimeout(timer);
  worker?.terminate();
  statusEl.textContent = "Comparing…";
  $("#prev").disabled = $("#next").disabled = true;
  timer = setTimeout(() => {
    const data = texts();
    panes.forEach(
      (p, s) =>
        (p.el.querySelector("footer").textContent =
          (data[s] ? p.view.state.doc.lines : 0).toLocaleString() +
          " lines   ·   " +
          data[s].length.toLocaleString() +
          " characters   ·   UTF-8"),
    );
    worker = new Worker("dist/worker.js");
    worker.onerror = () => finish({ error: "Comparison failed" });
    worker.onmessage = (e) => finish(e.data);
    worker.postMessage([
      ...data,
      {
        ws: $("#optIgnoreWS").checked,
        ic: $("#optIgnoreCase").checked,
        char: $("#inlineMode").value === "char",
      },
    ]);
  }, 130);
}
function finish({ groups: result = [], stats = [0, 0, 0], error }) {
  worker.terminate();
  groups = result;
  active = -1;
  panes.forEach(highlight);
  document
    .querySelectorAll("nav b")
    .forEach((el, i) => (el.textContent = error ? "–" : stats[i]));
  statusEl.textContent = error
    ? "Unavailable"
    : groups.length
      ? groups.length + (groups.length === 1 ? " change" : " changes")
      : texts().every((t) => !t)
        ? "Ready"
        : texts()[0] === texts()[1]
          ? "Identical"
          : "Match with filters";
  if (error) {
    notify(error);
    unified = only = false;
  }
  window.api.status(
    error || texts().every((t) => !t)
      ? "ready"
      : groups.length
        ? "different"
        : "same",
  );
  ready = true;
  $("#prev").disabled = $("#next").disabled = !groups.length;
  show();
  draw();
}
function show() {
  for (const [id, v] of [
    ["split", !unified && !only],
    ["unified", unified || only],
    ["only", only],
  ]) {
    $("#" + id).classList.toggle("active", v);
    $("#" + id).setAttribute("aria-pressed", v);
  }
  review.hidden = !(unified || only);
  panes.forEach((p) => (p.view.dom.inert = !review.hidden));
  review.replaceChildren();
  if (review.hidden || !ready) return;
  const [a, b] = texts().map(lines);
  if (!only && a.length + b.length > 40000) {
    only = true;
    notify("Showing changes only for large comparisons");
    show();
    return;
  }
  let i = 0,
    j = 0;
  function row(cls, num, value, spans = []) {
    const div = document.createElement("div"),
      ln = document.createElement("small");
    div.className = cls;
    ln.textContent = num;
    div.append(ln);
    let from = 0;
    for (const [x, y] of spans) {
      const mark = document.createElement("span");
      mark.className = "mark";
      mark.textContent = value.slice(x, y);
      div.append(value.slice(from, x), mark);
      from = y;
    }
    div.append(value.slice(from));
    review.append(div);
  }
  function equal(end) {
    if (only && end > i) {
      const count = end - i;
      row(
        "fold",
        "",
        count + (count === 1 ? " unchanged line" : " unchanged lines"),
      );
      j += count;
      i = end;
    }
    while (i < end) {
      if (a[i] !== b[j]) {
        row("", i + 1 + "   ·   left", a[i]);
        row("", j + 1 + "   ·   right", b[j]);
      } else row("", i + 1 + "    " + (j + 1), a[i]);
      i++;
      j++;
    }
  }
  groups.forEach((g, k) => {
    equal(g.start[0]);
    const before = review.childElementCount;
    for (let t = 0; t < g.size[0]; t++)
      row("del", "−   " + (i + 1), a[i++], g.marks[t]?.[0]);
    for (let t = 0; t < g.size[1]; t++)
      row("ins", "+   " + (j + 1), b[j++], g.marks[t]?.[1]);
    review.children[before].id = "group" + k;
  });
  equal(a.length);
  if (active >= 0) jump(active);
}
function draw() {
  const ctx = map.getContext("2d"),
    h = (map.height = map.clientHeight * 2);
  map.width = 30;
  const style = getComputedStyle(document.documentElement);
  for (const [k, g] of groups.entries()) {
    ctx.fillStyle = style
      .getPropertyValue(
        k === active
          ? "--accent"
          : !g.size[0]
            ? "--green"
            : !g.size[1]
              ? "--red"
              : "--amber",
      )
      .trim();
    const s = g.size[0] ? 0 : 1;
    g.y = g.start[s] / panes[s].view.state.doc.lines;
    ctx.fillRect(
      3,
      Math.min(h - 6, g.y * h),
      24,
      Math.max(6, (h * g.size[s]) / panes[s].view.state.doc.lines),
    );
  }
}
function jump(k) {
  if (!ready || !groups.length) return;
  active = (k + groups.length) % groups.length;
  statusEl.textContent = active + 1 + " of " + groups.length;
  const g = groups[active];
  if (!review.hidden) {
    review.querySelector(".current")?.classList.remove("current");
    const el = $("#group" + active);
    if (!el) return;
    el.classList.add("current");
    el.scrollIntoView({ block: "center" });
  } else {
    const s = g.size[0] ? 0 : 1,
      v = panes[s].view,
      pos = v.state.doc.line(g.start[s] + 1).from;
    v.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: "center" }),
    });
  }
  draw();
}
map.onclick = (e) => {
  let best = Infinity,
    index = 0;
  groups.forEach((g, k) => {
    const d = Math.abs(g.y - e.offsetY / map.clientHeight);
    if (d < best) {
      best = d;
      index = k;
    }
  });
  jump(index);
};
window.addEventListener("resize", draw);
$("#next").onclick = () => jump(active + 1);
$("#prev").onclick = () => jump(active < 0 ? -1 : active - 1);
$("#only").onclick = () => {
  only = !only;
  show();
};
$("#split").onclick = () => {
  unified = only = false;
  show();
  if (active >= 0) jump(active);
};
$("#unified").onclick = () => {
  unified = true;
  only = false;
  show();
};
$("#swap").onclick = () => {
  const [a, b] = texts(),
    name = panes[0].name;
  load(panes[0], b, panes[1].name);
  load(panes[1], a, name);
};
for (const id of ["optIgnoreWS", "optIgnoreCase", "themeMode", "inlineMode"]) {
  const el = $("#" + id),
    check = el.type === "checkbox";
  if (check) el.checked = localStorage[id] === "1";
  else if (localStorage[id]) el.value = localStorage[id];
  el.onchange = () => {
    localStorage[id] = check ? Number(el.checked) : el.value;
    if (id === "themeMode") theme();
    else schedule();
  };
}
$("#help").onclick = () => {
  $("pre").textContent =
    "F7 / Shift F7       Next / previous change\n⌘ O / ⌘ ⇧ O         Open original / modified\n⌘ ⇧ S               Swap sides\n⌘ ⇧ D               Changes only\n⌘ 1 / ⌘ 2           Side by side / unified\n⌘ Z                 Undo in focused pane\n\nEdits stay in memory. Copy to keep your changes."
      .replaceAll("⌘", navigator.platform.includes("Mac") ? "⌘" : "Ctrl")
      .replaceAll("⇧", "Shift");
  $("dialog").showModal();
};
window.addEventListener(
  "keydown",
  (e) => {
    if ($("dialog").open) return;
    const key = e.key.toLowerCase();
    let btn;
    if (key === "f7") btn = e.shiftKey ? "prev" : "next";
    else if (e.metaKey || e.ctrlKey)
      btn =
        key === "o"
          ? "open"
          : e.shiftKey
            ? { s: "swap", d: "only" }[key]
            : { 1: "split", 2: "unified" }[key];
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      if (btn === "open") openFile(panes[+e.shiftKey]);
      else $("#" + btn).click();
    }
  },
  true,
);
system.onchange = theme;
theme();
schedule();
panes[0].view.focus();

window.api.onPair((pair) => {
  pair.forEach(({ text, name }, i) => load(panes[i], text, name));
});
if (compact) {
  document.title = "Quick Compare";
  $("#reset").onclick = () => {
    panes.forEach((p) => load(p, ""));
    panes[0].view.focus();
  };
  $("#expand").onclick = () => window.api.expand(texts());
  $("#dismiss").onclick = () => window.api.hide();
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") window.api.hide();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "themeMode") {
      $("#themeMode").value = e.newValue;
      theme();
    }
  });
  for (const id of ["optIgnoreWS", "optIgnoreCase"])
    $("#" + id).checked = false;
}
