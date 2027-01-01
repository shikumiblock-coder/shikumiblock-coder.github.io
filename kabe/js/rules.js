// 年ごとの決まりのデータ。計算に使う数字はすべてここに置く(calc.js に直接書かない)。
// 1つの項目 = { value, label, source: { name, url }, checked, verified }
// verified: false は「公式の本文でまだ照合していない(仕様書の△・8節の残り)」数字。

const CHECKED = "2027-01-01";

const src = (name, url) => ({ name, url });
const S = {
  tool: src("このツールの設定(公式の数字ではない)", null),
  nta1410: src("国税庁 タックスアンサー No.1410 給与所得控除", "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1410.htm"),
  nta1199: src("国税庁 タックスアンサー No.1199 基礎控除", "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1199.htm"),
  nta1175: src("国税庁 タックスアンサー No.1175 勤労学生控除", "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1175.htm"),
  nta1177: src("国税庁 タックスアンサー No.1177 特定親族特別控除", "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1177.htm"),
  nta1180: src("国税庁 タックスアンサー No.1180 扶養控除", "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1180.htm"),
  nta2260: src("国税庁 タックスアンサー No.2260 所得税の税率", "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/2260.htm"),
  aramashi: src("国税庁 令和8年度 源泉所得税の改正のあらまし", "https://www.nta.go.jp/publication/pamph/gensen/2026kaisei.pdf"),
  kobeR8: src("神戸市 令和8年度からの住民税の主な改正内容", "https://www.city.kobe.lg.jp/a83576/kurashi/tax/shikenminze/r8kaisei.html"),
  kobeR9: src("神戸市 令和9年度からの住民税の主な改正内容", "https://www.city.kobe.lg.jp/a83576/kurashi/tax/shikenminze/r9kaisei.html"),
  soumu: src("総務省 地方税制度 個人住民税", "https://www.soumu.go.jp/main_sosiki/jichi_zeisei/czaisei/czaisei_seido/150790_06.html"),
  soumuHistory: src("総務省 これまでの個人住民税の主な改正について PDFの14ページ目(基本額35万円×級地の率1.0・0.9・0.8+10万円)", "https://www.soumu.go.jp/main_content/000767350.pdf#page=14"),
  yokohamaTax: src("横浜市 個人の市民税・県民税について", "https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/zeikin/y-shizei/kojin-shiminzei-kenminzei/kojin-shiminzei-shosai/kojin.html"),
  yokohamaMinor: src("横浜市港南区 未成年者の非課税措置の改正について", "https://www.city.yokohama.lg.jp/konan/kurashi/koseki_zei_hoken/zeikin/kojin/miseinensha.html"),
  localTax295: src("地方税法 第295条(個人の住民税の非課税の範囲)", "https://laws.e-gov.go.jp/law/325AC0000000226#Mp-Ch_3-Se_1-Ss_1-At_295"),
  localTax314: src("地方税法 第314条の2(住民税の所得控除)", "https://laws.e-gov.go.jp/law/325AC0000000226#Mp-Ch_3-Se_1-Ss_2-At_314_2"),
  localTax3146: src("地方税法 第314条の6(調整控除 市町村民税)", "https://laws.e-gov.go.jp/law/325AC0000000226#Mp-Ch_3-Se_1-Ss_2-At_314_6"),
  localTax37: src("地方税法 第37条(調整控除 道府県民税)", "https://laws.e-gov.go.jp/law/325AC0000000226#Mp-Ch_2-Se_1-Ss_2-Di_1-At_37"),
  gensen2026: src("国税庁 令和8年分 源泉徴収税額表", "https://www.nta.go.jp/publication/pamph/gensen/zeigakuhyo2026/data/01-07.pdf"),
  gensen2027: src("国税庁 令和9年分 源泉徴収税額表", "https://www.nta.go.jp/publication/pamph/gensen/zeigakuhyo2027/data/01-07.pdf"),
  yokohamaAdjust: src("横浜市 税額控除(調整控除)", "https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/zeikin/y-shizei/kojin-shiminzei-kenminzei/kojin-shiminzei-shosai/zeigakukoujoR8.html"),
  nta2030: src("国税庁 タックスアンサー No.2030 還付申告", "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/2030.htm"),
  pensionLaw: src("国民年金法 第7条(被保険者の年齢)", "https://laws.e-gov.go.jp/law/334AC0000000141#Mp-Ch_2-At_7"),
  roundingLaw: src("国税通則法 第119条(税額の端数計算)", "https://laws.e-gov.go.jp/law/337AC0000000066#Mp-Ch_9-At_119"),
  mhlwCommute: src("厚生労働省 社会保障審議会年金部会 資料「年収の壁等」14ページ(被扶養認定の収入に通勤手当を含む図)", "https://www.mhlw.go.jp/content/12601000/001148321.pdf#page=14"),
  nenkinThreeQuarter: src("日本年金機構 年金Q&A パートタイマーの加入(週40時間×4分の3=30時間)", "https://www.nenkin.go.jp/section/faq/kounen/hihokensha/20140902-07.html"),
  toolGuide: src("このツールの設定(このツールの概算。給与だけ・子1人の場合)", null),
  yokohamaForest: src("横浜市 森林環境税の課税", "https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/zeikin/y-shizei/kojin-shiminzei-kenminzei/kojin-shiminzei-shosai/default202310132114.html"),
  nenkin150: src("日本年金機構 19歳以上23歳未満の被扶養者の年間収入要件", "https://www.nenkin.go.jp/oshirase/taisetu/2025/202508/0819.html"),
  nenkinDependent: src("日本年金機構 家族を被扶養者にするときの手続き", "https://www.nenkin.go.jp/service/kounen/tekiyo/hihokensha1/20141202.html"),
  nenkinExpand: src("日本年金機構 短時間労働者の適用拡大のご案内", "https://www.nenkin.go.jp/oshirase/topics/2021/0219.html"),
};

const e = (value, label, source, verified = true) => ({ value, label, source, checked: CHECKED, verified });

// 2026年分と2027年分で同じ決まり(年ごとに違う物は下の YEARS で上書きする)
const COMMON = {
  // 所得税
  salaryDeductionMin: e(740000, "給与所得控除の最低額", S.nta1410),
  salaryZeroIncomeBelow: e(741000, "給与所得が0になる給与の上限(未満)", S.aramashi),
  salaryFlatDeductionBelow: e(2191000, "給与から最低額を引く式が使える給与の上限(未満)", S.aramashi),
  salaryFixedSteps: e(
    [
      { below: 2193000, income: 1451000 },
      { below: 2196000, income: 1453000 },
      { below: 2200000, income: 1456000 },
    ],
    "給与219.1万円以上220万円未満の給与所得(固定値)", S.aramashi),
  salaryLimitExclusive: e(2200000, "このツールが計算する給与の上限(未満)", S.nta1410),
  basicDeductionIncomeTax: e(1040000, "所得税の基礎控除(合計所得が対象範囲の帯)", S.nta1199),
  kinroIncomeLimit: e(890000, "勤労学生控除の合計所得の上限", S.nta1175),
  kinroDeductionIncomeTax: e(270000, "所得税の勤労学生控除", S.nta1175),
  incomeTaxRatePercent: e(5, "所得税の税率(最初の段)%", S.nta2260),
  parentBracketRates: e([5, 10, 20, 23, 33, 40, 45], "所得税の税率の段(親の税金の目安で選べる値)%", S.nta2260),
  incomeTaxSurtaxPermille: e(1021, "基準の税額にかける割合(千分率)。復興特別所得税など込み", S.nta2260),
  taxableFloorUnit: e(1000, "課税所得の切捨ての単位", S.nta2260),
  taxFloorUnit: e(100, "税額の切捨ての単位", S.roundingLaw),

  // 住民税
  basicDeductionResident: e(430000, "住民税の基礎控除", S.localTax314),
  kinroDeductionResident: e(260000, "住民税の勤労学生控除", S.localTax314),
  perCapitaExemptIncome: e({ 1: 450000, 2: 415000, 3: 380000 }, "均等割が非課税になる合計所得の上限(級地ごと)", S.soumuHistory),
  incomeLevyExemptIncome: e(450000, "所得割が非課税になる合計所得の上限", S.kobeR9),
  cityRatePercent: e(6, "所得割 市町村民税の率 %", S.soumu),
  prefRatePercent: e(4, "所得割 道府県民税の率 %", S.soumu),
  cityAdjustPercent: e(3, "調整控除 市町村民税の率 %", S.localTax3146),
  prefAdjustPercent: e(2, "調整控除 道府県民税の率 %", S.localTax37),
  // 政令指定都市に住んでいる場合(合計は同じで、市と県の分け方と端数が変わる)
  cityRateDesignatedPercent: e(8, "所得割 政令指定都市の市民税の率 %", S.yokohamaTax),
  prefRateDesignatedPercent: e(2, "所得割 政令指定都市の道府県民税の率 %", S.yokohamaTax),
  cityAdjustDesignatedPercent: e(4, "調整控除 政令指定都市の市民税の率 %", S.yokohamaAdjust),
  prefAdjustDesignatedPercent: e(1, "調整控除 政令指定都市の道府県民税の率 %", S.yokohamaAdjust),
  adjustBase: e(50000, "調整控除の人的控除の差(基礎控除分)", S.localTax3146),
  adjustBaseKinro: e(60000, "調整控除の人的控除の差(勤労学生控除あり)", S.localTax3146),
  perCapitaLevy: e(4000, "均等割(標準)", S.soumu),
  forestTax: e(1000, "森林環境税", S.yokohamaForest),
  minorAgeBelow: e(18, "住民税の未成年の年齢(未満)", S.yokohamaMinor),
  minorReferenceDay: e({ yearOffset: 1, month: 1, day: 1 }, "住民税の未成年を判定する日(翌年1月1日)", S.yokohamaMinor),
  minorExemptIncome: e(1350000, "未成年者が非課税になる合計所得の上限", S.localTax295),

  // 親の控除
  ageReferenceDay: e({ yearOffset: 0, month: 12, day: 31 }, "扶養の年齢を判定する日(12月31日)", S.nta1180),
  dependentMinAge: e(16, "扶養控除の対象になる年齢(以上)", S.nta1180),
  specificAgeMin: e(19, "特定扶養親族の年齢(以上)", S.nta1180),
  specificAgeBelow: e(23, "特定扶養親族の年齢(未満)", S.nta1180),
  dependentIncomeLimit: e(620000, "扶養控除を受けられる子の合計所得の上限", S.nta1180),
  dependentGeneralIncomeTax: e(380000, "所得税の扶養控除(一般)", S.nta1180),
  dependentGeneralResidentTax: e(330000, "住民税の扶養控除(一般)", S.localTax314),
  dependentSpecificIncomeTax: e(630000, "所得税の特定扶養控除", S.nta1180),
  dependentSpecificResidentTax: e(450000, "住民税の特定扶養控除", S.localTax314),
  specialRelativeSteps: e(
    [
      { incomeMax: 850000, incomeTax: 630000, residentTax: 450000 },
      { incomeMax: 900000, incomeTax: 610000, residentTax: 450000 },
      { incomeMax: 950000, incomeTax: 510000, residentTax: 450000 },
      { incomeMax: 1000000, incomeTax: 410000, residentTax: 410000 },
      { incomeMax: 1050000, incomeTax: 310000, residentTax: 310000 },
      { incomeMax: 1100000, incomeTax: 210000, residentTax: 210000 },
      { incomeMax: 1150000, incomeTax: 110000, residentTax: 110000 },
      { incomeMax: 1200000, incomeTax: 60000, residentTax: 60000 },
      { incomeMax: 1230000, incomeTax: 30000, residentTax: 30000 },
    ],
    "特定親族特別控除の段(子の合計所得の上限ごと。住民税の額の段は神戸市の令和8年度版の表とも一致)", S.nta1177),

  // 健康保険の扶養
  healthLimit: e(1300000, "健康保険の扶養の年間収入の上限(未満)", S.nenkinDependent),
  healthLimitYoung: e(1500000, "19〜22歳の年間収入の上限(未満)", S.nenkin150),
  healthYoungAgeMin: e(19, "150万円の対象年齢(以上)", S.nenkin150),
  healthYoungAgeBelow: e(23, "150万円の対象年齢(未満)", S.nenkin150),
  commuteCountsInHealth: e(true, "健康保険の判定に交通費を含める", S.mhlwCommute),
  monthsPerYear: e(12, "月の目安を出す月数", S.tool),

  // 勤め先の社会保険
  insuranceWeeklyHours: e(20, "短時間労働者の週の労働時間(以上)", S.nenkinExpand),
  insuranceThreeQuarterHours: e(30, "通常の労働者の4分の3にあたる週の時間の目安(以上)", S.nenkinThreeQuarter),
  insuranceEmployerSizes: e([{ fromMonth: 1, min: 51 }], "対象になる勤め先の人数(以上)", S.nenkinExpand),
  insuranceSmallerSizeLater: e({ year: 2027, month: 10, min: 36 }, "人数の条件が下がる時期と人数", S.nenkinExpand),

  // 給料から引かれる所得税(画面の説明に使う。税額の計算には使わない)
  withholdingMonthlyStart: e(105000, "扶養0人・甲欄で所得税が引かれ始める月の給料(社会保険料などを引いた後)", S.gensen2026),
  secondJobWithholdingPer100k: e(3063, "2か所目(乙欄)で少ない給料から引かれる割合(10万分率)", S.gensen2026),

  // 画面の文と選択肢に使う
  kinroOtherIncomeLimit: e(100000, "勤労学生控除を使える給与以外の所得の上限", S.nta1175),
  nationalPensionAge: e(20, "国民年金に入る年齢(以上)", S.pensionLaw),
  refundClaimYears: e(5, "還付申告ができる年数", S.nta2030),
  parentBracketTaxableSteps: e([1950000, 3300000, 6950000, 9000000, 18000000, 40000000], "所得税の税率が次の段になる課税される所得", S.nta2260),
  parentBracketSalaryGuide: e([6300000, 7600000, 12000000, 14200000, 23200000, 44600000], "税率が次の段になる親の年収のおよその目安", S.toolGuide),
  birthChoiceAgeMin: e(15, "生まれ年の選択に出す年末の年齢(以上)", S.tool),
  birthChoiceAgeMax: e(29, "生まれ年の選択に出す年末の年齢(以下)", S.tool),

  // 入力の範囲
  maxAge: e(120, "入力を受け付ける年齢の上限", S.tool),
  maxWeeklyHours: e(168, "1週間の時間の上限", S.tool),
};

export const YEARS = {
  2026: { ...COMMON },
  2027: {
    ...COMMON,
    withholdingMonthlyStart: e(111000, "扶養0人・甲欄で所得税が引かれ始める月の給料(社会保険料などを引いた後)", S.gensen2027),
    secondJobWithholdingPer100k: e(3063, "2か所目(乙欄)で少ない給料から引かれる割合(10万分率)", S.gensen2027),
    insuranceEmployerSizes: e(
      [{ fromMonth: 1, min: 51 }, { fromMonth: 10, min: 36 }],
      "対象になる勤め先の人数(以上)。2027年10月から36人", S.nenkinExpand),
  },
};
