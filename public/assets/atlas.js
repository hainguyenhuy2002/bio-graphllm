const contexts = [
  {key:"liver_cancer", name:"Liver cancer", image:"liver", pdo:60, lines:1, note:"Huh-7 is a hepatocellular carcinoma cell line. The source slide does not specify a liver cancer subtype.", pairs:[["Sorafenib","TTI-101"]]},
  {key:"gastric_cancer", name:"Gastric cancer", image:"gastric", pdo:14, lines:10, note:"This panel uses nine colorectal cell lines and PANC-1 as gastrointestinal proxies. It contains no gastric-derived cell line.", pairs:[["HLX22","Pertuzumab"],["Trastuzumab rezetecan","Pertuzumab"],["Trastuzumab deruxtecan","Pertuzumab"],["HLX22","Trastuzumab rezetecan"],["HLX22","Trastuzumab deruxtecan"]]},
  {key:"colon_cancer", name:"Colon cancer", image:"colon", pdo:20, lines:10, note:"The colorectal panel includes SW837, a rectal-derived proxy. The two source regimens are FOLFOX plus either bortezomib or cucurbitacin I.", regimens:[["Oxaliplatin","Leucovorin","Fluorouracil","Bortezomib"],["Oxaliplatin","Leucovorin","Fluorouracil","Cucurbitacin I"]]},
  {key:"biliary_tract_cancer", name:"Biliary tract cancer", image:"biliary", pdo:15, lines:1, note:"PANC-1 is a pancreatic ductal adenocarcinoma line used as a biliary proxy. No verified biliary-derived line was available.", pairs:[["Pertuzumab","HLX22"],["HLX22","Trastuzumab rezetecan"],["HLX22","Trastuzumab deruxtecan"],["Pertuzumab","Trastuzumab rezetecan"]]},
  {key:"breast_cancer", name:"Breast cancer", image:"breast", pdo:11, lines:10, note:"The panel uses breast-derived cell lines. It spans different receptor backgrounds and should not be interpreted as a uniformly HER2-positive panel.", pairs:[["Trastuzumab rezetecan","HLX22"],["Pertuzumab","Trastuzumab rezetecan"],["Pertuzumab","HLX22"]]},
];
const byId = (id) => document.getElementById(id);
const state = {rows: [], index: -1, request: null, illustration: "breast"};
const selectors = byId("contexts");
const results = byId("results-live");
const description = byId("results-note");
const status = byId("model-status");
const detail = byId("selected-pair");
const limit = byId("top-k");
const number = new Intl.NumberFormat("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
const identify = (...names) => names.map((name) => name.trim().toLowerCase()).sort().join("|");
const pairKey = (row) => identify(row.drug1, row.drug2);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function hospitalSource(context, row) {
  const key = pairKey(row);
  if (context.pairs?.some((pair) => identify(...pair) === key)) return "Pair listed in the hospital PDO slide.";
  const source = context.regimens?.filter((regimen) => {
    const names = new Set(regimen.map((name) => name.toLowerCase()));
    return names.has(row.drug1.toLowerCase()) && names.has(row.drug2.toLowerCase());
  });
  return source?.length
    ? "Pairwise expansion of " + source.map((regimen) => regimen.join(" + ")).join(" or ") + "."
    : "";
}

function updateStatus(value, text) {
  status.dataset.status = value;
  status.lastElementChild.textContent = text;
}

function showContext(context) {
  if (state.illustration !== context.image) {
    state.illustration = context.image;
    const stage = byId("organ-stage");
    const revision = Symbol(context.image);
    state.plateRevision = revision;
    const image = element("img", "organ-image");
    image.width = 580;
    image.height = 366;
    image.src = "/assets/" + context.image + ".svg";
    image.alt = "Anatomy schematic for " + context.name.toLowerCase();
    image.decode().catch(() => {}).then(() => {
      if (state.plateRevision !== revision) return;
      stage.querySelectorAll(".organ-image:not(:last-child)").forEach((old) => old.remove());
      const previous = stage.lastElementChild;
      previous.setAttribute("aria-hidden", "true");
      image.classList.add("reveal");
      stage.append(image);
      window.setTimeout(() => previous.remove(), 440);
    });
  }
  byId("plate-index").textContent = String(contexts.indexOf(context)+1).padStart(2,"0") + " / 05";
  byId("plate-name").textContent = context.name;
  const mobileImage = byId("mobile-image");
  const mobileSource = "/assets/" + context.image + ".svg";
  if (mobileImage.getAttribute("src") !== mobileSource) {
    mobileImage.src = mobileSource;
    mobileImage.alt = "Anatomy schematic for " + context.name.toLowerCase();
    if (window.matchMedia("(max-width: 630px) and (prefers-reduced-motion: no-preference)").matches) {
      mobileImage.animate([{opacity: .35}, {opacity: 1}], {duration: 250, easing: "ease-out"});
    }
  }
  byId("mobile-name").textContent = context.name;
  byId("context-title").textContent = context.name;
  byId("pdo-count").textContent = context.pdo;
  byId("line-count").textContent = context.lines;
  byId("context-note").textContent = context.note;
  for (const button of selectors.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.context === context.key));
  }
}

function selectPair(context, index) {
  const row = state.rows[index];
  if (!row) return;
  state.index = index;
  for (const button of results.querySelectorAll("[data-pair]")) button.setAttribute("aria-pressed", String(Number(button.dataset.pair) === index));
  const names = element("p", "pair-drugs");
  names.append(document.createTextNode(row.drug1), element("span", "", "+"), document.createTextNode(row.drug2));
  const score = element("div", "pair-score");
  score.append(element("b", "", number.format(row.synergy_score)), element("span", "", "Predicted Bliss"));
  const provenance = hospitalSource(context, row) || "Historical DrugComb candidate in this cancer panel.";
  detail.closest(".pair-panel").classList.toggle("is-pdo", Boolean(hospitalSource(context, row)));
  const badge = hospitalSource(context, row) ? element("span", "pdo-label", context.regimens ? "Hospital regimen pair" : "Hospital slide pair") : null;
  detail.replaceChildren(...(badge ? [badge] : []), names, score, element("p", "pair-note", provenance));
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    detail.animate([{opacity: 0.55, transform: "translateY(3px)"}, {opacity: 1, transform: "none"}], {duration: 240, easing: "ease-out"});
  }
}

function showRows(context, rows) {
  state.rows = rows;
  if (!rows.length) {
    results.replaceChildren(element("p", "empty", "No scored combinations are available for this context."));
    return;
  }
  const topScore = Math.max(1, ...rows.map((row) => row.synergy_score));
  const group = element("div", "rank-table");
  const header = element("div", "table-head");
  header.setAttribute("aria-hidden","true");
  header.append(element("span", "", "#"), element("span", "", "Drug combination"), element("span", "", "Bliss score"));
  group.append(header);
  const firstPdo = rows.findIndex((row) => hospitalSource(context, row));
  rows.forEach((row, index) => {
    const source = hospitalSource(context, row);
    const item = element("button", "rank-row" + (source ? " is-pdo" : "") + (index === firstPdo ? " pdo-lead" : ""));
    item.type = "button";
    item.dataset.pair = index;
    item.setAttribute("aria-pressed", "false");
    const names = element("span", "drug-names");
    names.append(element("span", "", row.drug1), element("span", "plus", "+"), element("span", "", row.drug2));
    if (source) names.append(element("span", "pdo-label", context.regimens ? "Regimen pair" : "Hospital PDO"));
    const metric = element("span", "score-cell");
    const bar = element("span", "bar");
    bar.setAttribute("aria-hidden", "true");
    bar.style.setProperty("--bar", Math.max(0, Math.min(100, row.synergy_score * 100 / topScore)) + "%");
    bar.append(element("b", ""));
    metric.append(bar, element("span", "score-text", number.format(row.synergy_score)));
    item.append(element("span", "rank-number", String(index+1).padStart(2,"0")), names, metric);
    item.addEventListener("click", () => selectPair(context, index));
    group.append(item);
  });
  results.replaceChildren(group);
  selectPair(context, Math.max(0, firstPdo));
}

async function load(context, {save = true} = {}) {
  state.request?.abort();
  const request = new AbortController();
  state.request = request;
  state.context = context;
  state.rows = [];
  const k = Number(limit.value);
  if (save) {
    const url = new URL(window.location.href);
    url.searchParams.set("cancer", context.key);
    url.searchParams.set("top_k", k);
    window.history.replaceState(null, "", url);
  }
  showContext(context);
  updateStatus("loading", "Loading scores");
  description.textContent = "Loading " + context.name.toLowerCase() + " rankings…";
  const skeleton = element("div", "loading");
  skeleton.setAttribute("aria-hidden","true");
  skeleton.append(element("span"), element("span"), element("span"));
  results.replaceChildren(skeleton);
  results.setAttribute("aria-busy","true");
  byId("hospital-key").hidden = true;
  detail.closest(".pair-panel").classList.remove("is-pdo");
  detail.replaceChildren(element("p","muted","Waiting for ranked pairs…"));
  try {
    const query = new URLSearchParams({cancer_type:context.key, top_k:k});
    const response = await fetch("/api/rankings?" + query.toString(), {signal:request.signal});
    if (!response.ok) throw new Error("Ranking service error");
    const rows = await response.json();
    if (request.signal.aborted) return;
    if (!Array.isArray(rows) || rows.some((row) => typeof row.drug1 !== "string" || typeof row.drug2 !== "string" || !Number.isFinite(row.synergy_score))) throw new Error("Invalid ranking data");
    const pdoCount = rows.filter((row) => hospitalSource(context, row)).length;
    byId("hospital-key").hidden = !pdoCount;
    description.textContent = context.name + " · " + rows.length + (rows.length === 1 ? " pair" : " pairs") + (pdoCount ? " · " + pdoCount + " linked to the hospital slide" : "");
    showRows(context, rows);
    updateStatus("live", "Live scores");
  } catch (error) {
    if (request.signal.aborted) return;
    description.textContent = "Could not load " + context.name.toLowerCase() + " rankings.";
    updateStatus("error", "Scores unavailable");
    const retry = element("button","retry","Retry");
    retry.type = "button";
    retry.addEventListener("click", () => load(context));
    results.replaceChildren(element("p","empty","The ranking service is temporarily unavailable."), retry);
    detail.replaceChildren(element("p","muted","Pair details will appear when the rankings load."));
  } finally {
    if (!request.signal.aborted) results.setAttribute("aria-busy","false");
  }
}

for (const context of contexts) {
  const button = element("button", "context-button");
  button.type = "button";
  button.dataset.context = context.key;
  button.setAttribute("aria-pressed","false");
  const image = element("img");
  image.src = "/assets/" + context.image + ".svg";
  image.alt = "";
  const title = element("span","",context.name);
  title.append(element("small","",context.pdo + " PDO cases"));
  button.append(image, title);
  button.addEventListener("click", () => { if (state.context !== context) load(context); });
  selectors.append(button);
}
limit.addEventListener("change", () => load(state.context));
const parameters = new URLSearchParams(window.location.search);
if (["3", "5", "10"].includes(parameters.get("top_k"))) limit.value = parameters.get("top_k");
load(contexts.find((context) => context.key === parameters.get("cancer")) || contexts[4], {save:false});
