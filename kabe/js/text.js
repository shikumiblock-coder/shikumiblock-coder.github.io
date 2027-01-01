// 画面に出す文を作る関数。DOM は使わない(node のテストで確かめる)。
import { YEARS } from "./rules.js";
import { calculate, parseDate, ageOn } from "./calc.js";

export const YEAR_LIST = Object.keys(YEARS).map(Number);
// 画面の表示だけの設定:残りがこの額以下なら「もうすぐ」
export const NEAR_MARGIN = 100000;

const valuesOf = (rules) => Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, v.value]));

export const yen = (n) => `${n.toLocaleString("ja-JP")}円`;
// 切りのよい金額は「163万円」の形にする
export const man = (n) => (n >= 10000 && n % 1000 === 0 ? `${(n / 10000).toLocaleString("ja-JP")}万円` : yen(n));

export const defaultYear = (now = new Date()) =>
  Math.min(Math.max(now.getFullYear(), Math.min(...YEAR_LIST)), Math.max(...YEAR_LIST));

// ---- 入力の読み取り ----

// 「8.5万」「120万」「1,200,000円」「１２０万」を円の整数にする。読めなければ null
export function parseYen(text) {
  const s = String(text ?? "").normalize("NFKC").replace(/[\s,、¥\\]/g, "").replace(/円$/, "");
  const m = /^(?:(\d+(?:\.\d+)?)万)?(?:(\d+(?:\.\d+)?)千)?(\d+)?$/.exec(s);
  if (!s || !m) return null;
  const total = Number(m[1] ?? 0) * 10000 + Number(m[2] ?? 0) * 1000 + Number(m[3] ?? 0);
  const rounded = Math.round(total);
  return Math.abs(total - rounded) < 1e-6 && Number.isSafeInteger(rounded) ? rounded : null;
}

export function birthText({ by, bm, bd }) {
  if (!by || !bm || !bd) return null;
  return `${by}-${String(bm).padStart(2, "0")}-${String(bd).padStart(2, "0")}`;
}

export function ageLine(year, fields) {
  const birth = parseDate(birthText(fields) ?? "");
  if (!birth) return "";
  const day = YEARS[year].ageReferenceDay.value;
  const age = ageOn(birth, year + day.yearOffset, day.month, day.day);
  return age < 0 ? "" : `${year}年${day.month}月${day.day}日時点で${age}歳`;
}

const MONEY_HINT = "数字で入れてください。例:1200000、120万、8.5万";

export function errorMessage(field, code, year) {
  if (code === "salary_out_of_range") {
    return `${man(YEARS[year].salaryLimitExclusive.value)}以上は、このツールでは計算できません。`;
  }
  const messages = {
    birth: code === "birth_in_future" ? "生まれた年を確かめてください。"
      : code === "birth_too_old" ? "生まれた年が古すぎます。" : "ない日付です。月と日を確かめてください。",
    salary: MONEY_HINT,
    commute: MONEY_HINT,
    hourlyWage: "時給は1円以上の数字で入れてください。",
    weeklyHours: `週の時間は0から${YEARS[year].maxWeeklyHours.value}の数字で入れてください。`,
  };
  return messages[field] ?? "この項目を選び直してください。";
}

// 画面の文字列(fields)から calc の入力を作る
export function buildInput(fields) {
  const errors = {};
  const missing = [];
  const year = Number(fields.year);
  const blank = (v) => v == null || String(v).trim() === "";

  const birth = birthText(fields);
  if (!birth) missing.push("生年月日");
  else if (!parseDate(birth)) errors.birth = errorMessage("birth", "invalid_date", year);

  const money = (key, field, { required, label } = {}) => {
    if (blank(fields[key])) {
      if (required) missing.push(label);
      return null;
    }
    const n = parseYen(fields[key]);
    if (n == null) errors[field] = errorMessage(field, "invalid", year);
    return n;
  };
  const salary = money("salary", "salary", { required: true, label: "給与の合計" });
  const commute = money("commute", "commute") ?? 0;
  const hourlyWage = money("wage", "hourlyWage");

  let weeklyHours = null;
  if (!blank(fields.hours)) {
    weeklyHours = Number(String(fields.hours).normalize("NFKC"));
    if (!Number.isFinite(weeklyHours)) errors.weeklyHours = errorMessage("weeklyHours", "invalid", year);
  }

  const gradeUnknown = fields.grade === "unknown" || blank(fields.grade);
  const input = {
    year,
    birth,
    studentType: fields.studentType,
    salary,
    commute,
    grade: gradeUnknown ? 1 : Number(fields.grade),
    gradeUnknown,
    designatedCity: Boolean(fields.designated),
    hourlyWage,
    weeklyHours: errors.weeklyHours ? null : weeklyHours,
    employerSize: blank(fields.size) ? null : Number(fields.size),
    parentBracket: blank(fields.bracket) ? null : Number(fields.bracket),
  };

  // 入っている項目だけを calc で検査して、どこを直すかを返す
  const check = calculate({ ...input, birth: birth ?? `${year - 20}-06-15`, salary: salary ?? 0 });
  if (!check.ok) {
    for (const { field, code } of check.errors) errors[field] ??= errorMessage(field, code, year);
  }
  const ready = missing.length === 0 && Object.keys(errors).length === 0;
  return { input: ready ? input : null, errors, missing };
}

// ---- 選択肢 ----

export function birthYearRange(year) {
  const r = valuesOf(YEARS[year]);
  return [year - r.birthChoiceAgeMax, year - r.birthChoiceAgeMin];
}

export function sizeOptions(year) {
  const r = valuesOf(YEARS[year]);
  const small = r.insuranceSmallerSizeLater.min;
  const current = r.insuranceEmployerSizes[0].min;
  return [
    [String(small - 1), `${small - 1}人以下`],
    [String(small), `${small}人から${current - 1}人`],
    [String(current), `${current}人以上`],
  ];
}

export function bracketOptions(year) {
  const r = valuesOf(YEARS[year]);
  const taxable = r.parentBracketTaxableSteps;
  const salary = r.parentBracketSalaryGuide;
  return r.parentBracketRates.map((rate, i) => {
    const head = `税率${rate}%・課税される所得`;
    if (i === 0) return [String(rate), `${head}${man(taxable[0])}未満(年収およそ${man(salary[0])}まで)`];
    if (i === taxable.length) return [String(rate), `${head}${man(taxable[i - 1])}以上(年収およそ${man(salary[i - 1])}から)`];
    return [String(rate), `${head}${man(taxable[i - 1])}から${man(taxable[i])}未満(年収およそ${man(salary[i - 1])}から${man(salary[i])})`];
  });
}

// ---- 共通の文 ----

const taxOf = (result) => result.residentTax[result.residentTax.selected];
const isMinor = (result) => result.ages.residentMinor;

// 勤労学生控除を申告する前提と、しない場合の額
function kinroPremise(result) {
  const { withKinro, withoutKinro, selected } = result.residentTax;
  if (selected !== "withKinro" || withKinro.annualTax === withoutKinro.annualTax) return "";
  return `(勤労学生控除を申告した場合。しない場合${yen(withoutKinro.annualTax)})`;
}

function gradeNote(input, result) {
  if (!input.gradeUnknown || isMinor(result)) return null;
  const r = valuesOf(YEARS[input.year]);
  const from = (grade) => man(r.perCapitaExemptIncome[grade] + r.salaryDeductionMin);
  return `1級地として計算。地域によっては${from(3)}・${from(2)}からかかります。`;
}

const leaveNote = (input, result) =>
  input.studentType === "leave" && result.residentTax.selected === "withKinro" && !isMinor(result)
    ? "休学中に勤労学生控除が使えるかは、学校か税務署に確認してください。" : null;

function yearNote(input, now) {
  const current = now.getFullYear();
  if (input.year === current) return null;
  const pick = YEAR_LIST.includes(current) ? `今の判定は${current}年分を選んでください。` : "";
  return `健康保険は${input.year}年に判定を受ける場合の目安です。${pick}`;
}

// 健康保険の上限までの差(どの場所でも同じ言い方にする)
function healthGap({ health }) {
  const { judgedAmount, limit, remaining } = health;
  if (judgedAmount < limit) return `あと ${yen(remaining)}`;
  if (judgedAmount === limit) return `上限(${man(limit)}未満)に達しています`;
  return `上限を${yen(judgedAmount - limit)}上回っています。${yen(limit - 1)}以下にするには${yen(judgedAmount - limit + 1)}減らす`;
}

// 勤め先の社会保険の状況
function insuranceState(input, result) {
  const ins = result.employerInsurance;
  const month = ins.appliesFrom ? Number(ins.appliesFrom.slice(5)) : null;
  return {
    now: ins.status === "likely" && !month,
    later: ins.status === "likely" && month
      ? { from: `${ins.appliesFrom.slice(0, 4)}年${month}月`, month, until: `${month - 1}月まで` } : null,
    unknown: ins.status === "unknown" && input.studentType !== "daytime",
    agreement: ins.reasons.includes("labor_agreement_possible"),
  };
}

const UNKNOWN_INSURANCE = "週の時間と勤め先の人数を入れないと、勤め先の社会保険に入るかは判定できません。";
const AGREEMENT = "人数の条件に満たない会社でも、労使の合意で社会保険の対象にしている場合があります。勤め先に確かめてください。";
const JOINS = "勤め先の社会保険に入る条件にあたります";



// ---- 3本のメーター ----

const STATE_LABEL = { ok: "目安の範囲内", near: "上限が近い", over: "目安を超える", none: "対象外", unknown: "まだ判定できません" };

const hoursText = (wall) =>
  (!wall.exceeded && wall.hoursLeft != null ? `(約${wall.hoursLeft.toLocaleString("ja-JP")}時間)` : "");

function meterFromWall(id, title, wall, current, limitText) {
  const over = wall.exceeded;
  const state = over ? "over" : wall.remaining <= NEAR_MARGIN ? "near" : "ok";
  return {
    id,
    title,
    state,
    stateLabel: STATE_LABEL[state],
    main: over ? `${yen(-wall.remaining)} 上回っています` : `あと ${yen(wall.remaining)}${hoursText(wall)}`,
    limitText,
    ratio: Math.min(1, current / Math.max(1, current + wall.remaining)),
    lines: [],
  };
}

// その人にとって、親の控除の「額」が最初に減る壁
const parentWall = (result) =>
  result.walls.find((w) => w.change === "parent_deduction_lost" || w.change === "parent_deduction_decreases"
    || w.change === "parent_deduction_zero");

export function meters(input, result, now = new Date()) {
  const r = valuesOf(YEARS[input.year]);
  const monthsLeft = input.year === now.getFullYear() ? 12 - now.getMonth() : 0;
  const monthly = (meter, wall) => {
    if (monthsLeft && !wall.exceeded) {
      meter.lines.push(`今の金額が「もう支払われた分」なら、残り${monthsLeft}か月で月${yen(Math.floor(wall.remaining / monthsLeft))}まで。`);
    }
  };

  const residentWall = result.walls.find((w) => w.id === "resident_tax" || w.id === "resident_tax_minor");
  const resident = meterFromWall("resident", "住民税", residentWall, input.salary,
    `給与${man(residentWall.amount)}を超えるとかかる`);
  if (residentWall.exceeded) {
    // 税額は小さいことが多いので、超えた額ではなく税額を大きく出し、色は注意の色にする
    resident.state = "near";
    resident.stateLabel = STATE_LABEL.over;
    resident.main = `住民税がかかります 年${yen(taxOf(result).annualTax)}`;
    const premise = kinroPremise(result);
    if (premise) resident.lines.push(premise);
    resident.lines.push(`${result.residentTax.fiscalYear}年度に払う分の目安です。`);
  } else {
    resident.main = `かかりません。${resident.main}`;
    monthly(resident, residentWall);
  }
  resident.lines.push(...[gradeNote(input, result), leaveNote(input, result)].filter(Boolean));

  let parent;
  const wall = parentWall(result);
  if (!wall) {
    parent = {
      id: "parent", title: "親の税金の扶養", state: "none", stateLabel: STATE_LABEL.none,
      main: `${r.dependentMinAge}歳未満は扶養控除がありません`, limitText: "", ratio: 0, lines: [],
    };
  } else {
    const specific = result.parent.category === "specific";
    parent = meterFromWall("parent", "親の税金の扶養", wall, input.salary,
      specific ? `給与${man(wall.amount)}を超えると親の控除が減り始める` : `給与${man(wall.amount)}を超えると親の控除がなくなる`);
    if (result.parent.kind === "specific_relative") {
      parent.lines.push(wall.exceeded
        ? "親の控除は満額より少なくなっています。"
        : "控除の名前が「特定親族特別控除」に変わりますが、額は満額のままです。親の手続きが必要です。");
    }
    monthly(parent, wall);
  }

  return [resident, parent, healthMeter(input, result, now)];
}

function healthMeter(input, result, now) {
  const healthWall = result.walls.find((w) => w.id === "health_dependent");
  const meter = meterFromWall("health", "親の健康保険の扶養", healthWall, result.health.judgedAmount,
    `年の見込みが${man(result.health.limit)}未満(交通費を含む)`);
  meter.main = `${healthGap(result)}${hoursText(healthWall)}`;
  meter.lines.push("この収入が今後1年続く場合の目安です。");
  const ins = insuranceState(input, result);
  if (ins.now) {
    meter.state = "over";
    meter.stateLabel = "外れる見込み";
    meter.main = JOINS;
    meter.limitText = "";
    meter.lines = ["勤め先の社会保険に入ると、収入が少なくても親の健康保険からは外れます。勤め先に確かめてください。"];
  } else if (ins.later) {
    const { from, until } = ins.later;
    meter.state = result.health.under ? "near" : "over";
    meter.stateLabel = `${from}から外れる見込み`;
    meter.main = `${until}:${meter.main}`;
    meter.lines.push(`${from}から:${JOINS}。親の健康保険から外れる見込みです。`);
    if (!result.health.under) meter.lines.push(`${until}は、自分で国民健康保険に入る必要がある場合があります。`);
  } else if (ins.unknown) {
    if (result.health.under) {
      meter.state = "unknown";
      meter.stateLabel = STATE_LABEL.unknown;
      meter.main = `収入だけで見ると ${meter.main}`;
    }
    meter.lines.push(UNKNOWN_INSURANCE);
  }
  if (ins.agreement) meter.lines.push(AGREEMENT);
  const year = yearNote(input, now);
  if (year) meter.lines.push(year);
  return meter;
}

// ---- 壁の一覧 ----

export function wallRows(input, result) {
  const ins = insuranceState(input, result);
  const healthStatus = () => {
    if (ins.now) return JOINS;
    if (ins.later) return `${ins.later.until}:${healthGap(result)}(${ins.later.month}月からは勤め先の社会保険)`;
    return ins.unknown ? `${healthGap(result)}(勤め先の社会保険は未判定)` : healthGap(result);
  };
  return result.walls.map((w) => {
    const health = w.id === "health_dependent";
    let what;
    switch (w.change) {
      case "resident_tax_starts": what = "住民税がかかり始める"; break;
      case "leaves_health_dependent": what = "親の健康保険の扶養から外れる"; break;
      case "parent_deduction_type_changes": what = "親の控除の種類が変わる(額は同じ)"; break;
      case "parent_deduction_lost": what = "親の扶養控除がなくなる"; break;
      case "kinro_deduction_lost": what = "勤労学生控除が使えなくなる(住民税が増えることがある)"; break;
      case "income_tax_threshold":
        what = `所得税の対象になる(実際に税が出るのは${man(w.firstPayableSalary)}から)`; break;
      default: {
        const a = w.deductionAfter;
        what = w.change === "parent_deduction_zero"
          ? "親の控除がゼロになる"
          : `親の控除が減る(超えた後:所得税${man(a.incomeTax)}、住民税${man(a.residentTax)})`;
      }
    }
    return {
      id: w.id,
      who: w.id.startsWith("parent_") ? "親" : "本人",
      amountText: health ? `${man(w.amount)}以上(交通費込み)` : `${man(w.amount)}超`,
      what,
      exceeded: w.exceeded || (health && ins.now),
      statusText: health ? healthStatus() : w.exceeded ? "超えています" : `あと${yen(w.remaining)}`,
      // 少しずつ減る途中の段は、折りたたみにまとめる(最初に減る段は残す)
      minor: w.change === "parent_deduction_decreases" && w !== parentWall(result),
    };
  });
}

// ---- くわしい結果 ----

const PARENT_KIND = (p) =>
  p.kind === "specific_relative" ? "特定親族特別控除"
    : p.kind === "none" ? "控除なし"
      : p.category === "specific" ? "特定扶養控除" : "扶養控除";

export function details(input, result, now = new Date()) {
  const r = valuesOf(YEARS[input.year]);
  const { incomeTax, residentTax, parent, health } = result;

  const income = {
    id: "income_tax",
    title: "本人の所得税(国の税金)",
    rows: [["1年の所得税の目安", yen(incomeTax.annualTax)]],
    lines: [],
  };
  if (result.notes.includes("kinro_affects_resident_tax_only")) {
    income.lines.push("勤労学生控除(働く学生の税金を軽くするしくみ)を使っても使わなくても、この年の所得税は同じです。差が出るのは住民税だけです。");
  }

  const resident = {
    id: "resident_tax",
    title: "本人の住民税(住んでいる市区町村と都道府県の税金)",
    rows: [
      ["勤労学生控除を使う場合", result.kinro.eligible ? yen(residentTax.withKinro.annualTax) : "使えません"],
      ["使わない場合", yen(residentTax.withoutKinro.annualTax)],
    ],
    lines: [
      `${residentTax.fiscalYear}年度(翌年の6月ごろから)に払う分の目安です。`,
      "勤労学生控除は、年末調整か申告で自分から出さないと使えません。",
      gradeNote(input, result),
      leaveNote(input, result),
    ].filter(Boolean),
  };

  const full = parent.fullDeduction;
  const parentBlock = { id: "parent", title: "親の税金への影響", rows: [], lines: [] };
  if (parent.category === "not_eligible") {
    parentBlock.lines.push(`${r.dependentMinAge}歳未満は扶養控除がないため、あなたの収入で親の控除は変わりません。`);
  } else {
    parentBlock.rows.push(
      ["控除の種類", PARENT_KIND(parent)],
      ["控除の額(所得税)", `${yen(parent.deduction.incomeTax)}(満額 ${man(full.incomeTax)})`],
      ["控除の額(住民税)", `${yen(parent.deduction.residentTax)}(満額 ${man(full.residentTax)})`],
      ["減った控除(所得税)", yen(parent.reduction.incomeTax)],
      ["減った控除(住民税)", yen(parent.reduction.residentTax)],
    );
    if (parent.taxIncrease != null) parentBlock.rows.push(["親の税金が増える額の目安(年)", `約${yen(parent.taxIncrease)}`]);
    else parentBlock.lines.push("「くわしい設定」で親の税率を選ぶと、親の税金が増える額の目安が出ます。");
    parentBlock.lines.push("控除とは、税金を計算する前に引ける金額のことです。減った額がそのまま税金になるわけではありません。");
  }

  const ins = insuranceState(input, result);
  const healthBlock = {
    id: "health",
    title: "親の健康保険の扶養",
    rows: ins.now
      ? [["判定", "勤め先の社会保険に入るため、外れる見込み"]]
      : [
        ["数える額(給与+交通費)", yen(health.judgedAmount)],
        ["条件", `年${man(health.limit)}未満`],
        ["月の目安", `${yen(health.monthlyGuide)}以下`],
        [ins.later ? `上限との差(${ins.later.until})` : "上限との差", healthGap(result)],
      ],
    lines: [
      "この収入が今後1年続く場合の目安です。1月から12月の合計だけでは決まりません。",
      "親と同じ家なら親の収入の半分未満、別の家なら仕送りより少ないことなども条件です。健康保険の組合ごとに運用がちがいます。",
    ],
  };
  if (ins.later) healthBlock.lines.push(`${ins.later.from}から:${JOINS}。`);
  if (ins.unknown) healthBlock.lines.push(UNKNOWN_INSURANCE);
  if (ins.agreement) healthBlock.lines.push(AGREEMENT);
  if (yearNote(input, now)) healthBlock.lines.push(yearNote(input, now));
  if (input.commute > 0) healthBlock.lines.push("交通費は、厚生労働省の資料では含める扱いです。最後は親の健康保険に確かめてください。");
  return [income, resident, parentBlock, healthBlock];
}

// ---- 状況に合った注意 ----

export function notes(input, result) {
  const r = valuesOf(YEARS[input.year]);
  const has = (code) => result.notes.includes(code);
  const list = [];
  const kinroSalary = r.kinroIncomeLimit + r.salaryDeductionMin;

  if (has("kinro_cliff") && input.salary >= kinroSalary - 200000 && input.salary <= kinroSalary + 150000) {
    const tax = (salary) => taxOf(calculate({ ...input, salary })).annualTax;
    list.push(`${man(kinroSalary)}には段差があります。1円でも超えると勤労学生控除が使えず、住民税が年${yen(tax(kinroSalary + 1) - tax(kinroSalary))}増えます。`);
  }
  const incomeWall = result.walls.find((w) => w.id === "income_tax");
  const threshold = incomeWall.amount;
  if (input.salary >= threshold - NEAR_MARGIN && input.salary < incomeWall.firstPayableSalary) {
    list.push(`${man(threshold)}を超えても、所得税はすぐには出ません。税額が出るのは給与${man(incomeWall.firstPayableSalary)}からです。`);
  }
  if (has("minor_resident_exempt")) {
    const limit = r.minorExemptIncome + r.salaryDeductionMin;
    list.push(`住民税の判定日(翌年の1月1日)に${r.minorAgeBelow}歳未満の人は、所得${man(r.minorExemptIncome)}(給与${man(limit)})まで住民税がかかりません。結婚したことがある人は対象外です。`);
    const tax = taxOf(calculate({ ...input, salary: limit + 1 })).annualTax;
    list.push(`給与${man(limit)}には段差があります。1円でも超えると、住民税が年${yen(tax)}一度にかかります。`);
  }
  if (gradeNote(input, result)) list.push(gradeNote(input, result));
  if (leaveNote(input, result)) list.push(leaveNote(input, result));
  const ins = insuranceState(input, result);
  if (has("self_insurance_needed")) {
    const when = ins.later
      ? `${ins.later.until}の間に親の健康保険の扶養から外れる場合は`
      : "親の健康保険の扶養から外れて、勤め先の社会保険にも入らない場合は";
    list.push(`${when}、自分で国民健康保険に入って保険料を払います。${r.nationalPensionAge}歳以上は国民年金も自分の手続きになります(学生は支払いを待ってもらう制度があります)。保険料はこのツールでは計算していません。`);
  }
  if (has("employer_insurance_leaves_parent")) {
    list.push("勤め先の社会保険に入ると保険料が給料から引かれ、親の健康保険の扶養からは外れます。");
  }
  if (input.studentType === "daytime") {
    list.push(`昼間の学生は、原則として勤め先の社会保険に入りません。ただしおおむね週${r.insuranceThreeQuarterHours}時間以上働くと入る場合があります。`);
  }
  const { appliesFrom, reasons, status } = result.employerInsurance;
  if (input.studentType !== "daytime" && (appliesFrom || reasons.includes("threshold_lowers_later")
    || (input.year === r.insuranceSmallerSizeLater.year && status === "unknown"))) {
    const later = r.insuranceSmallerSizeLater;
    list.push(`${later.year}年${later.month}月から、勤め先の社会保険の対象になる会社の人数が${later.min}人以上に広がります。`);
  }
  if (has("health_limit_returns_at_23")) {
    list.push(`次の年は${r.healthYoungAgeBelow}歳になるため、健康保険の上限は${man(r.healthLimit)}未満に戻ります。`);
  }
  if (has("kinro_school_condition")) {
    list.push(`勤労学生控除は、給与以外の所得が${man(r.kinroOtherIncomeLimit)}以下の人が対象です。専門学校などは対象にならない課程があるので学校に確かめてください。`);
  }
  if (input.grade !== 1 && !isMinor(result)) {
    const from = man(r.perCapitaExemptIncome[input.grade] + r.salaryDeductionMin);
    list.push(`${input.grade}級地では、給与${from}を超えると住民税(均等割)がかかります。自分の級地は市区町村で確かめてください。`);
  }
  list.push("次のものは計算していません:給与以外の収入(SNSの収益やフリマの利益など)、奨学金の基準、親の会社の家族手当(会社ごとの決まり)。");
  return list;
}

// ---- 親や店長に送る文 ----

const STUDENT_LABEL = { daytime: "昼間の学生", night: "夜間・定時制・通信の学生", leave: "休学中の学生", none: "学生ではない" };

export function shareText(input, result, now = new Date()) {
  const [resident, parent, health] = meters(input, result, now);
  const p = result.parent;
  const r = valuesOf(YEARS[input.year]);
  const ins = insuranceState(input, result);
  const residentLine = resident.main.startsWith("住民税がかかります")
    ? `・住民税:${resident.stateLabel}。年の目安 ${yen(taxOf(result).annualTax)}${kinroPremise(result)}`
    : `・住民税:${resident.stateLabel}。${resident.main}`;
  const healthLine = ins.now
    ? `・親の健康保険:${health.stateLabel}。${health.main}`
    : `・親の健康保険:${health.stateLabel}。${health.main}。条件は年${man(result.health.limit)}未満(交通費込み)。この収入が今後1年続く場合の目安`;
  const lines = [
    `【年収の壁の目安(${input.year}年分)】`,
    `条件:${input.year}年の年末に${result.ages.atYearEnd}歳・${STUDENT_LABEL[input.studentType]}`,
    `給与 ${yen(input.salary)}(交通費を除く)、交通費 ${yen(input.commute)}`,
    residentLine,
    gradeNote(input, result),
    leaveNote(input, result),
    p.category === "not_eligible"
      ? `・親の税金:${r.dependentMinAge}歳未満のため扶養控除はありません`
      : `・親の税金の扶養:${parent.stateLabel}。${parent.main}。${PARENT_KIND(p)}(所得税${man(p.deduction.incomeTax)}・住民税${man(p.deduction.residentTax)})`,
    healthLine,
    ins.later ? `・${ins.later.from}から:${JOINS}` : null,
    ins.unknown ? UNKNOWN_INSURANCE : null,
    yearNote(input, now),
    p.taxIncrease ? `・親の税金が増える額の目安:年 約${yen(p.taxIncrease)}` : null,
    "入力した条件での目安です。最後は勤め先・親の健康保険・市区町村に確かめます。",
  ];
  return lines.filter(Boolean).join("\n");
}

// ---- よくある疑問 ----

export function faq() {
  const a = valuesOf(YEARS[2026]);
  const b = valuesOf(YEARS[2027]);
  const rate = (a.secondJobWithholdingPer100k / 1000).toString();
  return [
    ["いつの分を数える?", ["1月から12月に「支払われた」給料で数えます。12月に働いて1月に払われた分は、次の年の分です。健康保険は別で、今後1年の見込みで見ます。"]],
    ["交通費は入れる?", ["税金では数えません。親の健康保険の扶養では数えます。厚生労働省の資料では含める扱いです。最後は親の健康保険に確かめてください。"]],
    ["バイトを掛け持ちしている", ["全部の給料を合計して入れてください。2か所以上から給料がある人は、申告が必要になることがあります。"]],
    ["給料から所得税が引かれていた", [
      `扶養している人がいない場合、社会保険料などを引いた後の月の給料が、2026年の支払い分は${yen(a.withholdingMonthlyStart)}以上、2027年は${yen(b.withholdingMonthlyStart)}以上で引かれ始めます。`,
      `掛け持ちの2か所目は、社会保険料などを引いた後の月の給料が${yen(a.withholdingMonthlyStart)}未満(2027年は${yen(b.withholdingMonthlyStart)}未満)なら${rate}%、それ以上はもっと高い率で引かれます。`,
      `引かれすぎた分は、年末調整か還付申告(払いすぎた税金を返してもらう申告。${a.refundClaimYears}年間できる)で戻ります。`,
    ]],
    ["うっかり超えてしまった", ["一時的に収入が増えた場合は、勤め先の証明を出して健康保険の扶養を続けられることがあります。まず親に伝えて、親の健康保険に確かめてください。", "税金は、親の年末調整や確定申告の内容を直す必要があるかもしれないので、親に早めに伝えてください。"]],
    ["「150万円まで」と聞いたのに、親に「130万円」と言われた", [`年齢で変わります。その年の12月31日に${a.healthYoungAgeMin}歳から${a.healthYoungAgeBelow - 1}歳の人は、健康保険の扶養が${man(a.healthLimitYoung)}未満です。それ以外の年齢は${man(a.healthLimit)}未満です。`]],
  ];
}

// ---- 根拠の一覧 ----

function formatValue(key, v) {
  if (key === "commuteCountsInHealth") return v ? "含める" : "含めない";
  if (key === "ageReferenceDay" || key === "minorReferenceDay") {
    return `${v.yearOffset ? "翌年" : "その年"}の${v.month}月${v.day}日`;
  }
  if (key === "salaryFixedSteps") return v.map((s) => `${man(s.below)}未満は${man(s.income)}`).join("、");
  if (key === "perCapitaExemptIncome") return Object.entries(v).map(([g, n]) => `${g}級地 ${man(n)}`).join("、");
  if (key === "specialRelativeSteps") {
    return v.map((s) => `所得${man(s.incomeMax)}以下:所得税${man(s.incomeTax)}・住民税${man(s.residentTax)}`).join("、");
  }
  if (key === "insuranceEmployerSizes") return v.map((s) => `${s.fromMonth}月から${s.min}人`).join("、");
  if (key === "insuranceSmallerSizeLater") return `${v.year}年${v.month}月から${v.min}人`;
  if (key === "parentBracketTaxableSteps" || key === "parentBracketSalaryGuide") return v.map(man).join("、");
  if (key === "refundClaimYears") return `${v}年間`;
  if (key === "nationalPensionAge") return `${v}歳`;
  if (key === "parentBracketRates") return `${v.join("、")}%`;
  if (key === "incomeTaxSurtaxPermille") return `${v / 10}%`;
  if (key === "secondJobWithholdingPer100k") return `${v / 1000}%`;
  if (/Percent$/.test(key)) return `${v}%`;
  if (/Hours$/.test(key)) return `週${v}時間`;
  if (/Age(Min|Below)?$/.test(key)) return `${v}歳`;
  return yen(v);
}

export function sourceRows(year) {
  return Object.entries(YEARS[year])
    .filter(([, e]) => e.source.url)
    .map(([key, e]) => ({
      label: e.label,
      value: formatValue(key, e.value),
      source: e.source.name,
      url: e.source.url,
      checked: e.checked,
      verified: e.verified,
    }));
}

export const lastChecked = () =>
  Object.values(YEARS).flatMap((rules) => Object.values(rules).map((e) => e.checked)).sort().at(-1);
