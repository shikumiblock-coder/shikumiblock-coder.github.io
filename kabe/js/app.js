// 画面の組み立て。文は text.js で作り、ここでは textContent だけで画面に入れる。
import {
  YEAR_LIST, defaultYear, yen, parseYen, ageLine, buildInput, meters, wallRows, details,
  notes, shareText, faq, sourceRows, lastChecked, birthYearRange, sizeOptions, bracketOptions,
} from "./text.js";
import { calculate } from "./calc.js";

const STORAGE_KEY = "kabe.v1";
const TEXT_IDS = ["by", "bm", "bd", "studentType", "salary", "commute", "wage", "grade", "hours", "size", "bracket"];
const ERROR_FIELDS = ["birth", "studentType", "salary", "commute", "hourlyWage", "weeklyHours"];
const INPUT_OF = { birth: ["by", "bm", "bd"], hourlyWage: ["wage"], weeklyHours: ["hours"] };

const $ = (id) => document.getElementById(id);
const yearRadios = [...document.querySelectorAll('input[name="year"]')];

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children.filter((c) => c != null));
  return node;
}

let shown = null; // いま画面に出している {input, result}
let liveTimer;

const selectedYear = () => Number(yearRadios.find((x) => x.checked)?.value ?? defaultYear());

function readFields() {
  const fields = Object.fromEntries(TEXT_IDS.map((id) => [id, $(id).value]));
  fields.year = selectedYear();
  fields.designated = $("designated").checked;
  return fields;
}

// 生まれ年・人数・税率の選択肢は、対象の年の決まりから作る(選んでいた値は残す)
let optionsYear = null;
function fillOptions(year) {
  if (year === optionsYear) return;
  optionsYear = year;
  const refill = (id, options) => {
    const node = $(id);
    const value = node.value;
    node.replaceChildren(node.options[0], ...options.map(([v, label]) => el("option", { value: v }, label)));
    node.value = options.some(([v]) => v === value) ? value : "";
  };
  const [from, to] = birthYearRange(year);
  refill("by", Array.from({ length: to - from + 1 }, (_, i) => [String(to - i), String(to - i)]));
  refill("size", sizeOptions(year));
  refill("bracket", bracketOptions(year));
}

function fillSelect(id, from, to) {
  const step = from <= to ? 1 : -1;
  for (let n = from; n !== to + step; n += step) $(id).append(el("option", { value: String(n) }, String(n)));
}

// ---- 保存と復元(この端末の中だけ) ----

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ savedIn: new Date().getFullYear(), fields: readFields() }));
  } catch { /* 保存できない設定でも計算は続ける */ }
}

function restore() {
  let data = null;
  try {
    data = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch { /* 壊れていたら使わない */ }
  let year = defaultYear();
  const f = data?.fields;
  // 年が明けたら、対象の年は今の年に戻す
  if (f && data.savedIn === new Date().getFullYear() && YEAR_LIST.includes(f.year)) year = f.year;
  for (const radio of yearRadios) radio.checked = Number(radio.value) === year;
  fillOptions(year);
  if (f) {
    for (const id of TEXT_IDS) {
      if (typeof f[id] !== "string") continue;
      const node = $(id);
      if (node.tagName !== "SELECT" || [...node.options].some((o) => o.value === f[id])) node.value = f[id];
    }
    $("designated").checked = f.designated === true;
  }
}

// ---- 描画 ----

function showErrors(errors) {
  for (const field of ERROR_FIELDS) {
    const message = errors[field] ?? "";
    $(`err-${field}`).textContent = message;
    for (const id of INPUT_OF[field] ?? [field]) {
      if (message) $(id).setAttribute("aria-invalid", "true");
      else $(id).removeAttribute("aria-invalid");
    }
  }
  if (errors.weeklyHours) $("more").open = true;
}

function echoMoney(id) {
  const n = parseYen($(id).value);
  let text = n == null ? "" : `= ${yen(n)}`;
  if (id === "salary" && n > 0 && n < 1000) text += `(${n}万円のことなら「${n}万」と入れてください)`;
  $(`echo-${id}`).textContent = text;
}

function meterItem(m) {
  const fill = el("span", { class: "fill" });
  fill.style.width = `${Math.round(m.ratio * 100)}%`;
  return el("li", { class: `meter is-${m.state}` },
    el("h3", {}, m.title),
    el("p", { class: "state" }, el("span", { class: "mark", "aria-hidden": "true" }), m.stateLabel),
    el("p", { class: "main" }, m.main),
    m.state === "none" ? null : el("div", { class: "bar", "aria-hidden": "true" }, fill),
    m.limitText ? el("p", { class: "limit" }, m.limitText) : null,
    ...m.lines.map((line) => el("p", { class: "line" }, line)));
}

function wallItem(w) {
  return el("li", w.exceeded ? { class: "passed" } : {},
    el("span", { class: "amount" }, w.amountText),
    el("span", { class: "who" }, w.who),
    el("span", { class: "what" }, w.what),
    el("span", { class: "status" }, w.statusText));
}

function detailBlock(d) {
  const dl = el("dl", {}, ...d.rows.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v))));
  return el("section", { class: "detail" }, el("h3", {}, d.title), d.rows.length ? dl : null,
    ...d.lines.map((line) => el("p", {}, line)));
}

let errorTimer;
function announceErrors(errors) {
  clearTimeout(errorTimer);
  errorTimer = setTimeout(() => {
    const text = Object.values(errors).join(" ");
    if ($("err-live").textContent !== text) $("err-live").textContent = text;
  }, 800);
}

function render() {
  fillOptions(selectedYear());
  const fields = readFields();
  $("age-line").textContent = ageLine(fields.year, fields);
  echoMoney("salary");
  echoMoney("commute");
  renderSources(fields.year);

  const { input, errors, missing } = buildInput(fields);
  showErrors(errors);
  announceErrors(errors);
  const result = input ? calculate(input) : null;
  shown = result?.ok ? { input, result } : null;

  $("results").hidden = !shown;
  $("empty").hidden = Boolean(shown);
  $("empty").textContent = missing.length
    ? `${missing.join("と")}を入れると、ここに結果が出ます。`
    : "赤い字の項目を直すと、結果が出ます。";
  $("copy-status").textContent = "";
  $("share-text").hidden = true;

  clearTimeout(liveTimer);
  if (!shown) {
    $("live").textContent = "";
    return;
  }

  const list = meters(input, result);
  $("meters").replaceChildren(...list.map(meterItem));
  const walls = wallRows(input, result);
  $("walls").replaceChildren(...walls.filter((w) => !w.minor).map(wallItem));
  const minor = walls.filter((w) => w.minor);
  $("walls-minor").replaceChildren(...minor.map(wallItem));
  $("walls-more").hidden = minor.length === 0;
  $("details").replaceChildren(...details(input, result).map(detailBlock));
  $("notes").replaceChildren(...notes(input, result).map((n) => el("li", {}, n)));

  // 読み上げは、入力が止まってから短くまとめて
  liveTimer = setTimeout(() => {
    $("live").textContent = list.map((m) => `${m.title}、${m.stateLabel}、${m.main}`).join("。");
  }, 800);
}

let sourceYear = null;
function renderSources(year) {
  if (year === sourceYear) return;
  sourceYear = year;
  $("source-year").textContent = String(year);
  $("sources").replaceChildren(...sourceRows(year).map((s) =>
    el("tr", {},
      el("td", {}, el("span", {}, s.label), el("strong", {}, s.value),
        s.verified ? null : el("em", { class: "unverified" }, "未確認")),
      el("td", {}, el("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, s.source),
        el("span", {}, `確認日 ${s.checked}`)))));
}

async function copy() {
  if (!shown) return;
  const text = shareText(shown.input, shown.result);
  try {
    await navigator.clipboard.writeText(text);
    $("copy-status").textContent = "コピーしました。LINEなどに貼り付けられます。";
  } catch {
    const area = $("share-text");
    area.value = text;
    area.hidden = false;
    area.select();
    $("copy-status").textContent = "自動でコピーできませんでした。下の文を長押しなどでコピーしてください。";
  }
}

function clearAll() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch { /* 何もしない */ }
  for (const id of TEXT_IDS) {
    const node = $(id);
    if (node.tagName === "SELECT") node.selectedIndex = 0;
    else node.value = "";
  }
  $("designated").checked = false;
  for (const radio of yearRadios) radio.checked = Number(radio.value) === defaultYear();
  render();
}

fillSelect("bm", 1, 12);
fillSelect("bd", 1, 31);
$("checked-date").textContent = lastChecked();
$("faq").replaceChildren(...faq().map(([q, answers]) =>
  el("details", { class: "more" }, el("summary", {}, q), ...answers.map((a) => el("p", {}, a)))));
restore();

const onEdit = (event) => {
  if (event.target.id === "share-text") return;
  render();
  save();
};
document.addEventListener("input", onEdit);
document.addEventListener("change", onEdit);
$("copy").addEventListener("click", copy);
$("clear").addEventListener("click", clearAll);
render();
