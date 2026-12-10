// The source figure's labels are preserved for the PDO compounds.
const names = new Map(Object.entries({
  "2-deoxy-d-glucose": "2-脱氧-D-葡萄糖",
  "5-fu": "5-Fu",
  "abt-263 (navitoclax)": "纳维托克",
  "amodiaquin dihydrochloride dihydrate": "盐酸阿莫地喹二水合物",
  "apilimod": "阿吡莫德",
  "bardoxolone methyl": "甲基巴多索隆",
  "bortezomib": "硼替佐米",
  "carfilzomib (pr-171)": "卡非佐米",
  "clomifene citrate": "枸橼酸氯米芬",
  "clomiphene citrate": "枸橼酸氯米芬",
  "colchicine": "秋水仙碱",
  "cucurbitacin i": "葫芦素I",
  "dasatinib": "达沙替尼",
  "docetaxel": "多西他赛",
  "emcyt (pharmacia)": "磷酸雌莫司汀钠",
  "erlotinib hydrochloride": "盐酸厄洛替尼",
  "favipiravir": "法匹拉韦",
  "fluorouracil": "5-Fu",
  "hlx22": "HLX22",
  "ixabepilone": "伊沙匹隆",
  "leucovorin": "亚叶酸钙",
  "lll-12": "LLL-12",
  "mercaptopurine": "巯嘌呤",
  "metformin": "二甲双胍",
  "mk-4827": "尼拉帕利",
  "navitoclax": "纳维托克",
  "omacetaxine mepesuccinate": "高三尖杉酯碱",
  "oxaliplatin": "奥沙利铂",
  "paclitaxel": "紫杉醇",
  "pertuzumab": "帕妥珠单抗",
  "piperacetazine": "哌西他嗪",
  "plicamycin": "普卡霉素",
  "sertraline hydrochloride": "盐酸舍曲林",
  "sildenafil": "西地那非",
  "sorafenib": "索拉非尼",
  "sunitinib malate": "苹果酸舒尼替尼",
  "tamoxifen citrate": "枸橼酸他莫昔芬",
  "temozolomide": "替莫唑胺",
  "toremifene citrate": "枸橼酸托瑞米芬",
  "trastuzumab deruxtecan": "DS8201",
  "trastuzumab rezetecan": "SHR-A1811",
  "tti-101": "TTI-101",
  "vandetanib": "凡德他尼",
  "vinblastine sulfate": "硫酸长春碱",
  "vismodegib": "维莫德吉",
}));

export function drugLabel(name, partner, cancerType) {
  const key = name.trim().toLowerCase();
  // This specific row is abbreviated in the source figure.
  if (cancerType === "biliary_tract_cancer" && key === "pertuzumab" &&
      partner.trim().toLowerCase() === "trastuzumab rezetecan") return "帕妥珠";
  return names.get(key) ?? name;
}
