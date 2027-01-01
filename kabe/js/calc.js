// 「年収の壁」の計算。副作用のない関数だけ。金額は円の整数で扱う。数字は rules.js から取る。
import { YEARS } from "./rules.js";

const STUDENT_TYPES = ["daytime", "night", "leave", "none"];

const valuesOf = (rules) => Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, v.value]));
const floorTo = (amount, unit) => Math.floor(amount / unit) * unit;
const percentOf = (amount, percent) => Math.floor((amount * percent) / 100);
const isYen = (n) => Number.isSafeInteger(n) && n >= 0;

// ---- 日付と年齢 ----

export function parseDate(text) {
  const m = typeof text === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return { y, m: mo, d };
}

// 誕生日の前日に年をとる = 「指定日の翌日」の時点の満年齢を数える
export function ageOn(birth, y, m, d) {
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const [ny, nm, nd] = [next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()];
  const before = nm < birth.m || (nm === birth.m && nd < birth.d);
  return ny - birth.y - (before ? 1 : 0);
}

const ageAtRule = (birth, year, day) => ageOn(birth, year + day.yearOffset, day.month, day.day);

function ages(birth, year, r) {
  const atYearEnd = ageAtRule(birth, year, r.ageReferenceDay);
  const residentMinor = ageAtRule(birth, year, r.minorReferenceDay) < r.minorAgeBelow;
  return { atYearEnd, residentMinor };
}

// ---- 入力の検査 ----

function validate(input) {
  const errors = [];
  const add = (field, code) => errors.push({ field, code });
  if (!input || typeof input !== "object") return { errors: [{ field: "input", code: "required" }] };

  const rules = Object.hasOwn(YEARS, input.year) && typeof input.year === "number" ? YEARS[input.year] : null;
  if (!rules) add("year", "unsupported_year");
  const r = rules ? valuesOf(rules) : null;

  const birth = parseDate(input.birth);
  if (!birth) add("birth", "invalid_date");
  else if (r) {
    if (birth.y > input.year) add("birth", "birth_in_future");
    else if (ageAtRule(birth, input.year, r.ageReferenceDay) > r.maxAge) add("birth", "birth_too_old");
  }

  if (!STUDENT_TYPES.includes(input.studentType)) add("studentType", "invalid_value");

  if (!isYen(input.salary)) add("salary", "not_a_non_negative_integer");
  else if (r && input.salary >= r.salaryLimitExclusive) add("salary", "salary_out_of_range");

  const commute = input.commute ?? 0;
  if (!isYen(commute)) add("commute", "not_a_non_negative_integer");

  if (![1, 2, 3].includes(input.grade)) add("grade", "invalid_value");

  const useKinro = input.useKinro ?? "auto";
  if (![true, false, "auto"].includes(useKinro)) add("useKinro", "invalid_value");

  const designatedCity = input.designatedCity ?? false;
  if (typeof designatedCity !== "boolean") add("designatedCity", "invalid_value");

  const { parentBracket } = input;
  if (parentBracket != null && r && !r.parentBracketRates.includes(parentBracket)) add("parentBracket", "invalid_value");

  const { hourlyWage, weeklyHours, employerSize } = input;
  if (hourlyWage != null && !(isYen(hourlyWage) && hourlyWage > 0)) add("hourlyWage", "not_a_positive_integer");
  if (weeklyHours != null && !(Number.isFinite(weeklyHours) && weeklyHours >= 0 && (!r || weeklyHours <= r.maxWeeklyHours))) {
    add("weeklyHours", "out_of_range");
  }
  if (employerSize != null && !isYen(employerSize)) add("employerSize", "not_a_non_negative_integer");

  return { errors, rules, r, birth, commute, useKinro, designatedCity };
}

// ---- 所得 ----

export function salaryIncome(salary, r) {
  if (salary < r.salaryZeroIncomeBelow) return 0;
  if (salary < r.salaryFlatDeductionBelow) return salary - r.salaryDeductionMin;
  const step = r.salaryFixedSteps.find((s) => salary < s.below);
  if (!step) throw new RangeError("salary_out_of_range");
  return step.income;
}

function kinroStatus(studentType, income, r) {
  const reasons = [];
  if (studentType === "none") reasons.push("not_student");
  if (income > r.kinroIncomeLimit) reasons.push("income_over_limit");
  return { eligible: reasons.length === 0, reasons };
}

// ---- 所得税 ----

function incomeTaxFor(income, withKinro, r) {
  const deductions = r.basicDeductionIncomeTax + (withKinro ? r.kinroDeductionIncomeTax : 0);
  const taxableIncome = floorTo(Math.max(0, income - deductions), r.taxableFloorUnit);
  // 税率%と千分率を掛けてから、まとめて1回だけ割る(小数の誤差を出さない)
  const scaled = taxableIncome * r.incomeTaxRatePercent * r.incomeTaxSurtaxPermille;
  const annualTax = floorTo(Math.floor(scaled / (100 * 1000)), r.taxFloorUnit);
  return { taxableIncome, annualTax };
}

// 初めて所得税が出る給与(壁を超えてもすぐには税が出ないため)
function firstPayableSalary(r) {
  let taxable = r.taxableFloorUnit;
  while (incomeTaxFor(taxable + r.basicDeductionIncomeTax, false, r).annualTax === 0) taxable += r.taxableFloorUnit;
  return r.basicDeductionIncomeTax + taxable + r.salaryDeductionMin;
}

// ---- 住民税 ----

function residentTaxFor(income, withKinro, { grade, minor, designatedCity }, r) {
  const rates = designatedCity
    ? [r.cityRateDesignatedPercent, r.cityAdjustDesignatedPercent, r.prefRateDesignatedPercent, r.prefAdjustDesignatedPercent]
    : [r.cityRatePercent, r.cityAdjustPercent, r.prefRatePercent, r.prefAdjustPercent];
  const exemptAsMinor = minor && income <= r.minorExemptIncome;
  const perCapitaExempt = exemptAsMinor || income <= r.perCapitaExemptIncome[grade];
  const incomeLevyExempt = exemptAsMinor || income <= r.incomeLevyExemptIncome;

  const deductions = r.basicDeductionResident + (withKinro ? r.kinroDeductionResident : 0);
  const taxableIncome = floorTo(Math.max(0, income - deductions), r.taxableFloorUnit);

  let cityLevy = 0;
  let prefLevy = 0;
  let transitionApplied = false;
  if (!incomeLevyExempt) {
    const adjustBase = Math.min(withKinro ? r.adjustBaseKinro : r.adjustBase, taxableIncome);
    const levy = (rate, adjust) =>
      floorTo(Math.max(0, percentOf(taxableIncome, rate) - percentOf(adjustBase, adjust)), r.taxFloorUnit);
    cityLevy = levy(rates[0], rates[1]);
    prefLevy = levy(rates[2], rates[3]);

    // 非課税の上限の直後の調整措置: 所得割の合計が「所得 − 上限」を超えないように、按分して減らす
    const total = cityLevy + prefLevy;
    const cap = income - r.incomeLevyExemptIncome;
    if (total > cap) {
      transitionApplied = true;
      cityLevy = floorTo(Math.floor((cityLevy * cap) / total), r.taxFloorUnit);
      prefLevy = floorTo(Math.floor((prefLevy * cap) / total), r.taxFloorUnit);
    }
  }

  const perCapita = perCapitaExempt ? 0 : r.perCapitaLevy;
  const forestTax = perCapitaExempt ? 0 : r.forestTax;
  const incomeLevy = cityLevy + prefLevy;
  return {
    taxableIncome,
    cityLevy,
    prefLevy,
    incomeLevy,
    perCapita,
    forestTax,
    annualTax: incomeLevy + perCapita + forestTax,
    exempt: { perCapita: perCapitaExempt, incomeLevy: incomeLevyExempt, asMinor: exemptAsMinor },
    transitionApplied,
  };
}

// ---- 親の控除 ----

function parentDeduction(age, income, r) {
  const none = { incomeTax: 0, residentTax: 0 };
  let category = "not_eligible";
  let full = none;
  let current = none;
  let kind = "none";

  if (age >= r.dependentMinAge) {
    const specific = age >= r.specificAgeMin && age < r.specificAgeBelow;
    category = specific ? "specific" : age >= r.specificAgeBelow ? "general_23plus" : "general";
    full = specific
      ? { incomeTax: r.dependentSpecificIncomeTax, residentTax: r.dependentSpecificResidentTax }
      : { incomeTax: r.dependentGeneralIncomeTax, residentTax: r.dependentGeneralResidentTax };
    if (income <= r.dependentIncomeLimit) {
      kind = "dependent";
      current = full;
    } else if (specific) {
      const step = r.specialRelativeSteps.find((s) => income <= s.incomeMax);
      if (step) {
        kind = "specific_relative";
        current = { incomeTax: step.incomeTax, residentTax: step.residentTax };
      }
    }
  }

  const pair = (a) => ({ incomeTax: a.incomeTax, residentTax: a.residentTax });
  return {
    category,
    kind,
    deduction: pair(current),
    fullDeduction: pair(full),
    reduction: { incomeTax: full.incomeTax - current.incomeTax, residentTax: full.residentTax - current.residentTax },
  };
}

// 満額の控除の時より親の税金が増える額の目安(円)。住民税の率は所得割の合計(市町村民税+道府県民税)
function parentTaxIncrease(reduction, bracketPercent, r) {
  const residentPercent = r.cityRatePercent + r.prefRatePercent;
  const scaled = reduction.incomeTax * bracketPercent * r.incomeTaxSurtaxPermille + reduction.residentTax * residentPercent * 1000;
  return Math.floor(scaled / (100 * 1000));
}

// ---- 健康保険の扶養と勤め先の社会保険 ----

function healthDependent(age, salary, commute, r) {
  const young = age >= r.healthYoungAgeMin && age < r.healthYoungAgeBelow;
  const limit = young ? r.healthLimitYoung : r.healthLimit;
  const judgedAmount = salary + (r.commuteCountsInHealth ? commute : 0);
  return {
    judgedAmount,
    limit,
    under: judgedAmount < limit,
    remaining: limit - 1 - judgedAmount,
    monthlyGuide: Math.floor((limit - 1) / r.monthsPerYear),
  };
}

function employerInsurance({ studentType, weeklyHours, employerSize }, year, r) {
  const result = (status, reasons, extra = {}) => ({ status, reasons, ...extra });
  const daytime = studentType === "daytime";

  if (weeklyHours != null && weeklyHours >= r.insuranceThreeQuarterHours) {
    return result("likely", ["weekly_hours_three_quarters"]);
  }
  if (daytime) return result("unlikely", ["daytime_student"]);
  if (weeklyHours == null) return result("unknown", ["weekly_hours_missing"]);
  if (weeklyHours < r.insuranceWeeklyHours) return result("unlikely", ["weekly_hours_under_20"]);
  if (employerSize == null) return result("unknown", ["employer_size_missing"]);

  const step = r.insuranceEmployerSizes.find((s) => employerSize >= s.min);
  if (!step) {
    const later = r.insuranceSmallerSizeLater;
    const reasons = ["employer_size_below_threshold", "labor_agreement_possible"];
    if (year < later.year && employerSize >= later.min) reasons.push("threshold_lowers_later");
    return result("unlikely", reasons);
  }
  const reasons = ["weekly_hours_20_or_more", "employer_size_meets", "assumes_over_two_months"];
  if (step.fromMonth > 1) {
    return result("likely", [...reasons, "applies_from_later_month"], {
      appliesFrom: `${year}-${String(step.fromMonth).padStart(2, "0")}`,
    });
  }
  return result("likely", reasons);
}

// ---- このあと来る壁 ----

function walls({ salary, commute, grade, studentType, hourlyWage, age, minor, health }, r) {
  const toSalary = (income) => income + r.salaryDeductionMin;
  const list = [];
  // lastSafe = その壁の影響をまだ受けない最大の額
  const push = (id, amount, change, { lastSafe = amount, basis = "salary", ...extra } = {}) => {
    const current = basis === "salary" ? salary : health.judgedAmount;
    const remaining = lastSafe - current;
    const wall = { id, amount, change, basis, remaining, exceeded: remaining < 0, ...extra };
    if (hourlyWage != null) wall.hoursLeft = Math.floor(Math.max(0, remaining) / hourlyWage);
    list.push(wall);
  };

  if (minor) {
    push("resident_tax_minor", toSalary(r.minorExemptIncome), "resident_tax_starts");
  } else {
    push("resident_tax", toSalary(r.perCapitaExemptIncome[grade]), "resident_tax_starts");
  }

  push("health_dependent", health.limit, "leaves_health_dependent", {
    lastSafe: health.limit - 1,
    basis: "salary_commute",
  });

  if (age >= r.dependentMinAge) {
    const specific = age >= r.specificAgeMin && age < r.specificAgeBelow;
    push("parent_dependent", toSalary(r.dependentIncomeLimit),
      specific ? "parent_deduction_type_changes" : "parent_deduction_lost");
    if (specific) {
      const steps = [{ incomeMax: r.dependentIncomeLimit }, ...r.specialRelativeSteps];
      // steps[i].incomeMax を超えると steps[i+1] の額になる(最後は0)
      for (let i = 1; i < steps.length; i++) {
        const next = steps[i + 1] ?? { incomeTax: 0, residentTax: 0 };
        const amount = toSalary(steps[i].incomeMax);
        push(`parent_special_${amount}`, amount, next.incomeTax === 0 ? "parent_deduction_zero" : "parent_deduction_decreases", {
          deductionAfter: { incomeTax: next.incomeTax, residentTax: next.residentTax },
        });
      }
    }
  }

  // 未成年の非課税の人には、勤労学生控除の有無で税が変わらないので出さない
  if (studentType !== "none" && !minor) {
    push("kinro_student", toSalary(r.kinroIncomeLimit), "kinro_deduction_lost");
  }

  push("income_tax", toSalary(r.basicDeductionIncomeTax), "income_tax_threshold", {
    firstPayableSalary: firstPayableSalary(r),
  });

  return list.sort((a, b) => a.amount - b.amount);
}

// ---- 注意のコード ----

// 未確認の数字のうち、この人の結果に関係する物のキー
function unverifiedUsed(rules, { commute }) {
  const relevant = {
    commuteCountsInHealth: commute > 0,
    nationalPensionAge: false, // 画面の説明だけに使う
  };
  return Object.keys(rules).filter((key) => !rules[key].verified && (relevant[key] ?? true));
}

function noteCodes({ age, minor, studentType, commute, kinro, health, insurance }) {
  const notes = ["estimate_only", "health_is_forecast", "municipal_rates_may_differ"];
  if (studentType !== "none") notes.push("kinro_school_condition", "kinro_other_income_limit");
  if (studentType !== "none" && !minor) notes.push("kinro_cliff");
  if (minor) notes.push("minor_resident_exempt");
  if (kinro.eligible && !minor) notes.push("kinro_affects_resident_tax_only");
  if (commute > 0) notes.push("commute_in_health_only");
  if (insurance.status === "likely") notes.push("employer_insurance_leaves_parent");
  // 社会保険が後の月から始まる場合は、それまでの間の分も知らせる
  if (!health.under && (insurance.status !== "likely" || insurance.appliesFrom)) notes.push("self_insurance_needed");
  if (age.specialYearBoundary) notes.push("health_limit_returns_at_23");
  return notes;
}

// ---- 入口 ----

export function calculate(input) {
  const { errors, rules, r, birth, commute, useKinro, designatedCity } = validate(input);
  if (errors.length) return { ok: false, errors };

  const { year, studentType, salary, grade } = input;
  const age = ages(birth, year, r);
  const income = salaryIncome(salary, r);
  const kinro = kinroStatus(studentType, income, r);
  const applyKinro = kinro.eligible && useKinro !== false;

  const incomeWith = incomeTaxFor(income, kinro.eligible, r);
  const incomeWithout = incomeTaxFor(income, false, r);
  const incomeTax = {
    ...(applyKinro ? incomeWith : incomeWithout),
    kinroApplied: applyKinro,
    withKinro: incomeWith,
    withoutKinro: incomeWithout,
  };

  const who = { grade, minor: age.residentMinor, designatedCity };
  const residentWith = residentTaxFor(income, kinro.eligible, who, r);
  const residentWithout = residentTaxFor(income, false, who, r);
  const residentTax = {
    selected: applyKinro ? "withKinro" : "withoutKinro",
    withKinro: residentWith,
    withoutKinro: residentWithout,
    fiscalYear: year + r.minorReferenceDay.yearOffset,
  };

  const parent = parentDeduction(age.atYearEnd, income, r);
  if (input.parentBracket != null) parent.taxIncrease = parentTaxIncrease(parent.reduction, input.parentBracket, r);
  const health = healthDependent(age.atYearEnd, salary, commute, r);
  const insurance = employerInsurance(input, year, r);

  const notes = noteCodes({
    age: { specialYearBoundary: age.atYearEnd === r.healthYoungAgeBelow - 1 },
    minor: age.residentMinor,
    studentType,
    commute,
    kinro,
    health,
    insurance,
  });
  const unverified = unverifiedUsed(rules, { commute });
  if (unverified.length) notes.push("unverified_figures");

  return {
    ok: true,
    year,
    ages: age,
    income: { salary, salaryIncome: income },
    kinro,
    incomeTax,
    residentTax,
    parent,
    health,
    employerInsurance: insurance,
    walls: walls({
      salary, commute, grade, studentType, hourlyWage: input.hourlyWage,
      age: age.atYearEnd, minor: age.residentMinor, health,
    }, r),
    notes,
    unverified,
  };
}
