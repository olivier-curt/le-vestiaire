// Jeu « Carrière · Où ? » : retrouver les clubs d'un joueur.
import donneesClubs from "../../data/clubs.json";
import { clubsEnTexte, aliasClubs } from "../donnees.js";
import { $, esc, twoStep } from "../commun/dom.js";
import { norm, lev, shuffle } from "../commun/texte.js";
import { PLAYERS, FAME_MULT } from "../commun/joueurs.js";
import { ajouterPartie, records, enregistrerRecord, histRows, showBest } from "../commun/historique.js";

// Clubs : lus dans data/clubs.json (voir src/donnees.js)
const CLUB_TXT = clubsEnTexte(donneesClubs);
const CCOL = {
  R: "#d4202a",
  W: "#ffffff",
  B: "#1f4fa8",
  SK: "#6cabdd",
  K: "#111111",
  Y: "#f5c518",
  G: "#1d7a3a",
  O: "#f07d1a",
  P: "#5a2d82",
  NV: "#0b1f4b",
  BG: "#7a1f3d",
  GR: "#8a8f94",
  GD: "#c9a227",
};
const CLUBS = {};
CLUB_TXT.trim()
  .split("\n")
  .forEach((l) => {
    const [n, c, a, b] = l.split(";");
    const col = (x) => (x ? (x[0] === "#" ? x : CCOL[x]) : null);
    CLUBS[n] = { country: c, c1: col(a), c2: col(b) };
  });
const CLUB_AL = aliasClubs(donneesClubs);
const STOP = new Set([
  "fc",
  "ac",
  "as",
  "sc",
  "cf",
  "ss",
  "afc",
  "cd",
  "rc",
  "club",
  "de",
  "du",
  "des",
  "la",
  "le",
  "the",
  "sv",
  "vfb",
  "vfl",
  "tsg",
]);
const cn = (s) =>
  norm(s)
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .join(" ");
const CKEYS = {};
function clubKeys(n) {
  if (!CKEYS[n]) {
    const k = new Set([cn(n), norm(n)]);
    (CLUB_AL[n] || "").split(",").forEach((a) => {
      if (a) k.add(cn(a));
    });
    CKEYS[n] = [...k].filter(Boolean);
  }
  return CKEYS[n];
}
function clubExact(g, n) {
  return clubKeys(n).includes(g);
}
function clubFuzzy(g, n) {
  return clubKeys(n).some((k) => {
    const tol = k.length >= 9 ? 2 : k.length >= 5 ? 1 : 0;
    return tol && lev(g, k) <= tol;
  });
}

const ODIFF = {
  facile: { err: 6, mult: 1, colors: true, txt: "6 erreurs autorisées par joueur, tous les indices." },
  moyen: { err: 4, mult: 1.5, colors: true, txt: "4 erreurs par joueur. Points ×1,5." },
  expert: { err: 2, mult: 2, colors: false, txt: "2 erreurs par joueur, pas d'indice couleurs. Points ×2." },
};
const HCOST = { pays: 10, init: 15, lettre: 10, couleurs: 30 };
const OS = { diff: "facile", fame: "all", nat: "all", rounds: 10 };
let SEEN_O = new Set();
try {
  SEEN_O = new Set(JSON.parse(localStorage.getItem("seen_ou") || "[]"));
} catch (e) {}
function saveSeenO() {
  try {
    localStorage.setItem("seen_ou", JSON.stringify([...SEEN_O]));
  } catch (e) {}
}
function oPool() {
  return PLAYERS.filter(
    (p) =>
      p.clubs.length >= 3 &&
      !SEEN_O.has(p.name) &&
      (OS.fame === "all" || p.fame == +OS.fame) &&
      (OS.nat === "all" || (OS.nat === "fr" ? p.nat === "France" : p.nat !== "France")),
  );
}
export function oRefresh() {
  $("oDiffHint").textContent = ODIFF[OS.diff].txt;
  const n = oPool().length;
  $("oPool").textContent = n
    ? `${n} joueurs jamais joués avec ces filtres` + (n < OS.rounds ? ` : la partie en fera ${n}.` : ".")
    : "Tu as déjà joué tous les joueurs de ces filtres. Change les filtres ou remets le compteur à zéro.";
  $("oReset").hidden = !SEEN_O.size;
  $("oStart").disabled = n === 0;
}
document.querySelectorAll(".seg[data-o]").forEach((seg) =>
  seg.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    OS[seg.dataset.o] = seg.dataset.o === "rounds" ? +b.dataset.v : b.dataset.v;
    oRefresh();
  }),
);

let O = null;
const isL = (ch) => /[\p{L}\p{N}]/u.test(ch);
function oStart() {
  const list = shuffle(oPool()).slice(0, OS.rounds);
  if (!list.length) return;
  O = { list, i: 0, score: 0, clubsFound: 0, hist: [], saved: false };
  $("oSetup").hidden = true;
  $("oEnd").hidden = true;
  $("history").hidden = true;
  $("oGame").hidden = false;
  oNew();
}
function oNew() {
  const p = O.list[O.i];
  O.r = {
    p,
    err: ODIFF[OS.diff].err,
    done: false,
    sel: 0,
    pts: 0,
    slots: p.clubs.map((c) => ({
      club: c,
      info: CLUBS[c] || { country: null },
      st: "todo",
      rev: new Set(),
      pays: false,
      coul: false,
      used: 0,
      pts: 0,
    })),
  };
  $("oName").textContent = p.name;
  $("oMeta").textContent = `${p.pos} · ${p.nat} · ${p.clubs.length} étapes de carrière`;
  $("oMsg").textContent = "";
  $("oMsg").className = "msg";
  $("oGuess").value = "";
  $("oPlay").hidden = false;
  $("oResult").hidden = true;
  oRender();
  setTimeout(() => {
    try {
      $("oGuess").focus({ preventScroll: true });
    } catch (e) {}
  }, 0);
}
function pattern(s) {
  const name = s.club;
  return [...name].map((ch, i) => (!isL(ch) ? ch : s.st !== "todo" || s.rev.has(i) ? ch : "_")).join("");
}
function shirt(c1, c2) {
  return `<svg width="34" height="28" viewBox="0 0 120 100" aria-hidden="true"><path d="M38 8 L60 26 L82 8 L100 14 L116 34 L102 44 L94 36 L94 92 L26 92 L26 36 L18 44 L4 34 L20 14 Z" fill="${c1}" stroke="#14201a" stroke-width="5" stroke-linejoin="round"/><path d="M20 14 L4 34 L18 44 L26 36 Z M100 14 L116 34 L102 44 L94 36 Z" fill="${c2}" stroke="#14201a" stroke-width="5" stroke-linejoin="round"/></svg>`;
}
function oRender() {
  const r = O.r;
  $("oSlots").innerHTML = r.slots
    .map((s, i) => {
      const chips = [];
      if (s.pays && s.info.country) chips.push(`<span class="clue">${esc(s.info.country)}</span>`);
      if (s.coul && s.info.c1)
        chips.push(`<span class="clue swatch">${shirt(s.info.c1, s.info.c2 || s.info.c1)}</span>`);
      const showPat = s.st === "todo" && s.rev.size > 0;
      const body =
        s.st === "todo"
          ? showPat
            ? `<span class="pat">${esc(pattern(s))}</span>`
            : `<span class="q">?</span>`
          : `<span class="cname">${esc(s.club)}</span>`;
      const tag =
        s.st === "ok"
          ? `<span class="pts">+${s.pts}</span>`
          : s.st === "ko"
            ? `<span class="miss">Manqué</span>`
            : "";
      return `<button type="button" class="oslot ${s.st}${i === r.sel && !r.done ? " sel" : ""}" data-i="${i}"><span class="onum">${i + 1}</span>${body}${chips.length ? `<span class="ochips">${chips.join("")}</span>` : ""}${tag}</button>`;
    })
    .join("");
  const found = r.slots.filter((s) => s.st === "ok").length;
  $("oScore").textContent = O.score;
  $("oRound").textContent = `${Math.min(O.i + 1, O.list.length)}/${O.list.length}`;
  $("oFound").textContent = `${found}/${r.slots.length}`;
  $("oBar").style.width = (O.i / O.list.length) * 100 + "%";
  $("oLives").textContent =
    `Erreurs restantes : ${"●".repeat(r.err)}${"○".repeat(ODIFF[OS.diff].err - r.err)}`;
  const s = r.slots[r.sel],
    todo = s && s.st === "todo" && !r.done,
    info = s ? s.info : {};
  $("oSel").textContent = todo
    ? `Indices pour le club n°${r.sel + 1}`
    : "Touche un club encore à trouver pour demander un indice";
  $("oHPays").disabled = !todo || s.pays || !info.country;
  $("oHInit").disabled = !todo || s.init;
  $("oHLettre").disabled = !todo || ![...s.club].some((ch, i) => isL(ch) && !s.rev.has(i));
  $("oHCoul").disabled = !todo || s.coul || !info.c1 || !ODIFF[OS.diff].colors;
  $("oHCoul").textContent = info.c1 || !todo ? "Couleurs du maillot (−30)" : "Couleurs indisponibles";
}
$("oSlots").addEventListener("click", (e) => {
  const b = e.target.closest(".oslot");
  if (!b || !O || O.r.done) return;
  O.r.sel = +b.dataset.i;
  oRender();
});
function oSlotPts(s) {
  return Math.max(5, Math.round(40 * ODIFF[OS.diff].mult * FAME_MULT[O.r.p.fame] - s.used));
}
function oMsg(t, ok) {
  $("oMsg").textContent = t;
  $("oMsg").className = "msg " + (ok ? "ok" : "ko");
}
$("oForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const r = O && O.r;
  if (!r || r.done) return;
  const raw = $("oGuess").value;
  const g = cn(raw);
  if (!g) return;
  const todo = r.slots.filter((s) => s.st === "todo");
  let hit = todo.find((s) => clubExact(g, s.club)) || todo.find((s) => clubFuzzy(g, s.club));
  if (hit) {
    const same = r.slots.filter((s) => s.st === "todo" && s.club === hit.club);
    let gain = 0;
    same.forEach((s) => {
      s.pts = oSlotPts(s);
      s.st = "ok";
      gain += s.pts;
    });
    O.score += gain;
    O.clubsFound += same.length;
    r.pts += gain;
    oMsg(`${hit.club}${same.length > 1 ? ` (×${same.length})` : ""} · +${gain} pts`, true);
    const cur = r.slots[r.sel];
    if (cur.st !== "todo") {
      const n = r.slots.findIndex((s) => s.st === "todo");
      if (n >= 0) r.sel = n;
    }
  } else if (r.slots.some((s) => s.st === "ok" && (clubExact(g, s.club) || clubFuzzy(g, s.club))))
    oMsg("Déjà trouvé.", false);
  else {
    r.err--;
    oMsg(
      r.err > 0
        ? `Pas dans sa carrière. Encore ${r.err} erreur${r.err > 1 ? "s" : ""} possible${r.err > 1 ? "s" : ""}.`
        : "Plus d'erreur possible.",
      false,
    );
  }
  $("oGuess").value = "";
  if (!r.slots.some((s) => s.st === "todo")) oEnd(true);
  else if (r.err <= 0) oEnd(false);
  else oRender();
});
function useHint(kind, fn) {
  const r = O.r,
    s = r.slots[r.sel];
  if (!s || s.st !== "todo" || r.done) return;
  fn(s);
  s.used += HCOST[kind];
  oRender();
}
$("oHPays").onclick = () =>
  useHint("pays", (s) => {
    s.pays = true;
  });
$("oHInit").onclick = () =>
  useHint("init", (s) => {
    s.init = true;
    [...s.club].forEach((ch, i, a) => {
      if (isL(ch) && (i === 0 || !isL(a[i - 1]))) s.rev.add(i);
    });
  });
$("oHLettre").onclick = () =>
  useHint("lettre", (s) => {
    const hid = [...s.club].map((ch, i) => (isL(ch) && !s.rev.has(i) ? i : -1)).filter((i) => i >= 0);
    if (hid.length) s.rev.add(hid[(Math.random() * hid.length) | 0]);
  });
$("oHCoul").onclick = () =>
  useHint("couleurs", (s) => {
    s.coul = true;
  });
$("oSkip").onclick = () => {
  if (O && !O.r.done) oEnd(false);
};
function oEnd(all) {
  const r = O.r;
  r.done = true;
  let bonus = 0;
  if (all) {
    bonus = Math.round(50 * ODIFF[OS.diff].mult);
    O.score += bonus;
    r.pts += bonus;
  }
  r.slots.forEach((s) => {
    if (s.st === "todo") s.st = "ko";
  });
  SEEN_O.add(r.p.name);
  saveSeenO();
  const found = r.slots.filter((s) => s.st === "ok").length,
    n = r.slots.length;
  O.hist.push({
    name: r.p.name,
    pos: `${found}/${n} clubs`,
    ok: found === n,
    res: found === n ? "Complète" : found ? "Partielle" : "Ratée",
    pts: r.pts,
  });
  oRender();
  $("oPlay").hidden = true;
  $("oResult").hidden = false;
  $("oRMsg").innerHTML =
    `${found}/${n} clubs trouvés <span class="pts">+${r.pts} pts</span>` +
    (all ? ` · bonus carrière complète +${bonus}` : "");
  $("oRMsg").className = "msg " + (found === n ? "ok" : found ? "" : "ko");
  $("oNext").textContent = O.i + 1 >= O.list.length ? "Voir le bilan" : "Joueur suivant";
  setTimeout(() => $("oNext").focus(), 0);
}
$("oNext").onclick = () => {
  O.i++;
  if (O.i >= O.list.length) oFinish();
  else oNew();
};
$("oQuit").onclick = () => oFinish();
function oFinish() {
  $("oGame").hidden = true;
  $("oEnd").hidden = false;
  $("history").hidden = false;
  if (!O.saved && O.hist.length) {
    O.saved = true;
    const found = O.hist.filter((h) => h.ok).length;
    ajouterPartie({
      game: "ou",
      date: Date.now(),
      score: O.score,
      found,
      played: O.hist.length,
      clubs: O.clubsFound,
      s: { ...OS },
      hist: O.hist,
    });
  }
  if (O.score > records.ou) enregistrerRecord("ou", O.score);
  showBest();
  $("oEScore").textContent = O.score + " pts";
  $("oELine").textContent =
    `${O.clubsFound} clubs trouvés, ${O.hist.filter((h) => h.ok).length} carrière${O.hist.filter((h) => h.ok).length > 1 ? "s" : ""} complète${O.hist.filter((h) => h.ok).length > 1 ? "s" : ""} sur ${O.hist.length}. Record : ${records.ou} pts.`;
  $("oETable").innerHTML = histRows(O.hist);
  oRefresh();
}
$("oStart").onclick = oStart;
$("oAgain").onclick = oStart;
$("oSettings").onclick = () => {
  $("oEnd").hidden = true;
  $("oSetup").hidden = false;
  $("history").hidden = false;
};
twoStep($("oReset"), "Remettre les joueurs joués à zéro", () => {
  SEEN_O.clear();
  saveSeenO();
  oRefresh();
});
