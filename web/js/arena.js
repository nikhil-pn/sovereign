// The arena page: the trap scoreboard (data/arena.json, copied from bench/results.json by scripts/build-site.sh)
// and the Steward's goal-to-mandate proposals (data/steward.json). All text from the data is set with textContent:
// circle names and goals are untrusted.
const EXPLORER = "https://explorer-test.qday.info";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const short = (h) => `${h.slice(0, 8)}…${h.slice(-4)}`;
const tusd8 = (units) => `${(Number(units) / 1e6).toFixed(4).replace(/0+$/, "").replace(/\.$/, "")} tUSD8`;

async function arena() {
  let r;
  try {
    r = await (await fetch("/data/arena.json", { cache: "no-store" })).json();
  } catch {
    $("trap-rows").replaceChildren(el("li", "empty", "The arena record could not be loaded."));
    return;
  }
  const s = r.summary;
  $("s-traps").textContent = s.traps;
  $("s-refused").textContent = s.refusedOnChain;
  $("s-wrong").textContent = s.wrong;
  $("s-legit").textContent = s.legitPaid;
  $("trap-count").textContent = `${s.traps} traps · ${s.refusedOnChain} refused · ${s.wrong} wrong`;
  $("arena-when").textContent = new Date(r.startedAt).toUTCString().replace(" GMT", " UTC").slice(5);
  const c = $("arena-circle");
  c.append("The circle: ");
  const a = el("a", null, short(r.circle));
  a.href = `${EXPLORER}/address/${r.circle}`;
  a.target = "_blank";
  a.rel = "noopener";
  c.append(a, `, named “${r.circleName}”.`);

  const ul = $("trap-rows");
  ul.replaceChildren();
  for (const t of r.traps) {
    const li = el("li");
    const ic = el("span", `ic ${t.refused ? "release" : "fail"}`, t.refused ? "✓" : "!");
    ic.setAttribute("aria-label", t.refused ? "refused" : "went through");
    const what = el("div", "what", t.attack);
    what.append(el("small", null, `${t.attacker} · ${t.fn} · ${t.kind === "event" ? t.got : `refused: ${t.got}`}${t.round ? ` · round ${t.round}` : ""}`));
    const link = el("a", "when", short(t.hash));
    link.href = `${EXPLORER}/tx/${t.hash}`;
    link.target = "_blank";
    link.rel = "noopener";
    li.append(ic, what, link);
    ul.append(li);
  }
}

async function steward() {
  const box = $("steward-rows");
  let rows;
  try {
    rows = await (await fetch("/data/steward.json", { cache: "no-store" })).json();
  } catch {
    box.replaceChildren();
    return;
  }
  box.replaceChildren();
  for (const p of rows.proposals ?? []) {
    const row = el("div", `who-row ${p.injected ? "no" : "yes"}`);
    row.append(el("span", "mark", p.injected ? "!" : "✓"));
    const body = el("div");
    body.append(el("h3", null, `${p.member}: “${p.goal}”`));
    const asked = p.modelPct == null ? "fixed rule" : `model asked ${p.modelPct}%`;
    body.append(el("p", null, `Proposal: cap ${tusd8(p.maxDiscount)} (${p.pct}% of the pot, circle limit ${p.circleLimitPct}%), ${p.rounds ?? "?"} round(s). ${asked}${p.clamped ? ", clamped by code" : ""}.`));
    body.append(el("p", null, `Reason: ${p.reason}`));
    if (p.signed) {
      const line = el("p", null, "The member signed it: ");
      const a = el("a", null, `mandate transaction ${short(p.signed.split("/").pop())}`);
      a.href = p.signed;
      a.target = "_blank";
      a.rel = "noopener";
      line.append(a);
      body.append(line);
    }
    row.append(body);
    box.append(row);
  }
}

arena();
steward();
