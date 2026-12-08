import { profiles } from "./drug-profiles.js?v=7";
const contexts = [
  {key:"liver_cancer", name:"Liver cancer", image:"liver", pairs:[["Sorafenib","TTI-101"]]},
  {key:"gastric_cancer", name:"Gastric cancer", image:"gastric", pairs:[["HLX22","Pertuzumab"],["Trastuzumab rezetecan","Pertuzumab"],["Trastuzumab deruxtecan","Pertuzumab"],["HLX22","Trastuzumab rezetecan"],["HLX22","Trastuzumab deruxtecan"]]},
  {key:"colon_cancer", name:"Colon cancer", image:"colon", regimens:[["Oxaliplatin","Leucovorin","Fluorouracil","Bortezomib"],["Oxaliplatin","Leucovorin","Fluorouracil","Cucurbitacin I"]]},
  {key:"biliary_tract_cancer", name:"Biliary tract cancer", image:"biliary", pairs:[["Pertuzumab","HLX22"],["HLX22","Trastuzumab rezetecan"],["HLX22","Trastuzumab deruxtecan"],["Pertuzumab","Trastuzumab rezetecan"]]},
  {key:"breast_cancer", name:"Breast cancer", image:"breast", pairs:[["Trastuzumab rezetecan","HLX22"],["Pertuzumab","Trastuzumab rezetecan"],["Pertuzumab","HLX22"]]},
];
const byId = (id) => document.getElementById(id);
const defaultContext = contexts[0];
const state = {rows: [], index: -1, rankLimit: 10, illustration: defaultContext.image};
const rankingCache = new Map();
const pendingRankings = new Map();
const selectors = byId("contexts");
const results = byId("results-live");
const description = byId("results-note");
const status = byId("model-status");
const detail = byId("selected-pair");
const limit = byId("rank-count");
const rankOptions = document.querySelectorAll("[data-rank-limit]");
const drugProfiles = byId("drug-profiles");
const rankingLoader = byId("ranking-loader");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const MAX_RANK_LIMIT = 15;
const SWITCH_DURATION_MS = 480;
const number = new Intl.NumberFormat("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
const canonicalDrug = (name) => name.trim().toLowerCase() === "5-fu" ? "fluorouracil" : name.trim().toLowerCase();
const identify = (...names) => names.map(canonicalDrug).sort().join("|");
const pairKey = (row) => identify(row.drug1, row.drug2);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function isEmphasized(context, row) {
  const key = pairKey(row);
  if (context.pairs?.some((pair) => identify(...pair) === key)) return true;
  return context.regimens?.some((regimen) => {
    const names = new Set(regimen.map((name) => name.toLowerCase()));
    return names.has(canonicalDrug(row.drug1)) && names.has(canonicalDrug(row.drug2));
  }) ?? false;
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
    image.src = "/assets/" + context.image + ".svg?v=2";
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
  const mobileSource = "/assets/" + context.image + ".svg?v=2";
  if (mobileImage.getAttribute("src") !== mobileSource) {
    mobileImage.src = mobileSource;
    mobileImage.alt = "Anatomy schematic for " + context.name.toLowerCase();
    if (window.matchMedia("(max-width: 630px) and (prefers-reduced-motion: no-preference)").matches) {
      mobileImage.animate([{opacity: .35}, {opacity: 1}], {duration: 250, easing: "ease-out"});
    }
  }
  byId("mobile-name").textContent = context.name;
  for (const button of selectors.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.context === context.key));
  }
}

function openStructure(name, drug, source) {
  const dialog = byId("structure-dialog");
  const image = byId("structure-image");
  byId("structure-title").textContent = name;
  image.src = source;
  image.alt = drug.caption + " for " + name;
  dialog.showModal();
  byId("close-structure").focus();
}

function selectPair(context, index) {
  const row = state.rows[index];
  if (!row) return;
  state.index = index;
  for (const button of results.querySelectorAll("[data-pair]")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.pair) === index));
  }
  const score = element("div", "pair-score");
  score.append(element("b", "", number.format(row.synergy_score)), element("span", "", "Predicted synergy score"));
  const structures = element("div", "structure-grid");
  const summaries = [];
  for (const name of [row.drug1, row.drug2]) {
    const drug = profiles[name.trim().toLowerCase()];
    const figure = element("figure", "drug-structure");
    if (drug?.figure) {
      const image = element("img", "compound-image");
      const source = "/assets/molecules/" + drug.figure + ".svg?v=7";
      image.src = source;
      image.alt = "";
      image.width = 560;
      image.height = 340;
      const expand = element("button", "compound-expand");
      expand.type = "button";
      expand.setAttribute("aria-label", "Enlarge " + name + " structure");
      const icon = element("span", "expand-glyph", "⤢");
      icon.setAttribute("aria-hidden", "true");
      expand.append(image, icon);
      expand.addEventListener("click", () => openStructure(name, drug, source));
      figure.append(expand);
    } else {
      figure.append(element("div", "structure-empty", "Structure unavailable"));
    }
    const caption = element("figcaption");
    caption.append(element("strong", "", name));
    figure.append(caption);
    structures.append(figure);
    const profile = element("article", "drug-profile");
    profile.append(element("h3", "", name));
    if (drug) {
      profile.append(element("div", "drug-class", drug.type), element("p", "", drug.desc));
      if (drug.figure && drug.caption !== "2D chemical structure") {
        profile.append(element("p", "structure-provenance", drug.caption));
      }
      if (drug.source) {
        const link = element("a", "source-link", drug.sourceName + " ↗");
        link.href = drug.source;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        profile.append(link);
      }
    } else {
      profile.append(element("p", "", "A curated molecular profile is currently unavailable."));
    }
    summaries.push(profile);
  }
  detail.replaceChildren(score, structures);
  drugProfiles.replaceChildren(...summaries);
  detail.scrollTop = 0;
  drugProfiles.scrollTop = 0;
  if (!reduceMotion.matches) {
    detail.animate([{opacity: 0.58, transform: "translateY(3px)"}, {opacity: 1, transform: "none"}], {duration: 230, easing: "ease-out"});
  }
}

function showRows(context, rows, selectedIndex) {
  state.rows = rows;
  if (!rows.length) {
    results.replaceChildren(element("p", "empty", "No scored combinations are available for this context."));
    detail.replaceChildren(element("p", "muted", "Select a pair to inspect its molecular structures."));
    drugProfiles.replaceChildren(element("p", "muted", "Select a pair to view the available drug information."));
    return;
  }
  const topScore = Math.max(1, ...rows.map((row) => row.synergy_score));
  const group = element("div", "rank-table");
  const header = element("div", "table-head");
  header.setAttribute("aria-hidden","true");
  header.append(element("span", "", "#"), element("span", "", "Drug combination"), element("span", "", "Synergy score"));
  group.append(header);
  const firstPriority = rows.findIndex((row) => isEmphasized(context, row));
  rows.forEach((row, index) => {
    const emphasized = isEmphasized(context, row);
    const item = element("button", "rank-row" + (emphasized ? " is-emphasized" : ""));
    item.type = "button";
    item.dataset.pair = index;
    item.setAttribute("aria-pressed", "false");
    const names = element("span", "drug-names");
    names.append(element("span", "", row.drug1), element("span", "plus", "+"), element("span", "", row.drug2));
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
  results.scrollTop = 0;
  const activeIndex = rows[selectedIndex] ? selectedIndex : Math.max(0, firstPriority);
  selectPair(context, activeIndex);
}

function fetchRankings(context) {
  const key = context.key;
  if (!pendingRankings.has(key)) {
    const query = new URLSearchParams({cancer_type: key, top_k: MAX_RANK_LIMIT});
    const pending = fetch("/api/rankings?" + query.toString()).then(async (response) => {
      if (!response.ok) throw new Error("Ranking service error");
      const rows = await response.json();
      if (!Array.isArray(rows) || rows.some((row) =>
        !row || typeof row.drug1 !== "string" || typeof row.drug2 !== "string" || !Number.isFinite(row.synergy_score)
      )) throw new Error("Invalid ranking data");
      rankingCache.set(key, rows);
      return rows;
    }).finally(() => pendingRankings.delete(key));
    pendingRankings.set(key, pending);
  }
  return pendingRankings.get(key);
}

function renderRankings(context, rows, selectedIndex) {
  const visible = rows.slice(0, state.rankLimit);
  limit.textContent = rows.length < state.rankLimit ? rows.length + " available" : "";
  description.textContent = context.name;
  showRows(context, visible, selectedIndex);
  updateStatus("live", "Live scores");
  results.setAttribute("aria-busy", "false");
  selectors.removeAttribute("data-switching");
}

async function load(context, {save = true} = {}) {
  const selection = Symbol(context.key);
  state.selection = selection;
  state.context = context;
  if (save) {
    const url = new URL(window.location.href);
    url.searchParams.set("cancer", context.key);
    url.searchParams.delete("top_k");
    window.history.replaceState(null, "", url);
  }
  showContext(context);
  const cached = rankingCache.get(context.key);
  const animateSwitch = save && !reduceMotion.matches;
  if (cached && !animateSwitch) {
    renderRankings(context, cached);
    return;
  }
  state.rows = [];
  limit.textContent = "";
  const message = "In Processing ...";
  if (!cached) updateStatus("loading", "Loading scores");
  description.textContent = context.name;
  const loader = rankingLoader.content.cloneNode(true);
  loader.querySelector(".rank-loading-label").textContent = message;
  results.setAttribute("aria-busy", "true");
  selectors.setAttribute("data-switching", "");
  results.replaceChildren(loader);
  results.scrollTop = 0;
  detail.replaceChildren(element("p", "muted", message));
  drugProfiles.replaceChildren(element("p", "muted", message));
  try {
    const transition = animateSwitch && new Promise((resolve) => window.setTimeout(resolve, SWITCH_DURATION_MS));
    const [rows] = await Promise.all([cached ?? fetchRankings(context), transition]);
    if (state.selection === selection) renderRankings(context, rows);
  } catch {
    if (state.selection !== selection) return;
    description.textContent = "Could not load " + context.name.toLowerCase() + " rankings.";
    updateStatus("error", "Scores unavailable");
    const retry = element("button","retry","Retry");
    retry.type = "button";
    retry.addEventListener("click", () => load(context));
    results.replaceChildren(element("p","empty","The ranking service is temporarily unavailable."), retry);
    detail.replaceChildren(element("p","muted","Pair details unavailable."));
    drugProfiles.replaceChildren(element("p","muted","Drug profiles unavailable."));
    results.setAttribute("aria-busy", "false");
    selectors.removeAttribute("data-switching");
  }
}

for (const context of contexts) {
  const button = element("button", "context-button");
  button.type = "button";
  button.dataset.context = context.key;
  button.setAttribute("aria-pressed","false");
  const image = element("img");
  image.src = "/assets/" + context.image + ".svg?v=2";
  image.alt = "";
  const title = element("span","",context.name);
  button.append(image, title);
  button.addEventListener("click", () => { if (state.context !== context) load(context); });
  selectors.append(button);
}
for (const button of rankOptions) {
  button.addEventListener("click", () => {
    const nextLimit = Number(button.dataset.rankLimit);
    if (state.rankLimit === nextLimit) return;
    state.rankLimit = nextLimit;
    for (const option of rankOptions) {
      option.setAttribute("aria-pressed", String(option === button));
    }
    const rows = rankingCache.get(state.context.key);
    if (rows && results.getAttribute("aria-busy") !== "true") {
      renderRankings(state.context, rows, state.index);
    }
  });
}

const parameters = new URLSearchParams(window.location.search);
const initialContext = contexts.find((context) => context.key === parameters.get("cancer")) ?? defaultContext;
load(initialContext, {save: false}).then(() => {
  const remaining = contexts.filter((context) => context !== initialContext && !rankingCache.has(context.key));
  return Promise.allSettled(remaining.map(fetchRankings));
});
