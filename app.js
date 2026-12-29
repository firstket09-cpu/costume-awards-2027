import { doc, getDoc, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
import { $, CANDIDATES, LABEL, byId, configured, db, total, board, rank, watchState, watchCounts, watchRole, bindLogin, roleProblem, logout, openModal, snow } from "./shared.js";

let state, stateError = false, user = null, role = null, authReady = false;
let counts = null, online = false, stopCounts = null, countsKey = "";
let turn = null, step = "cat", busy = false;   // turn = สิทธิ์โหวตของคนที่กำลังถือเครื่อง
const PENDING = "pendingBallot";               // เก็บเฉพาะเลขบัตรที่ส่งค้าง ไม่ได้เก็บคะแนน
const isStaff = () => role === "admin" || role === "kiosk";
const route = () => ["vote", "results"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";

function newId() { return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join(""); }
function newTurn() { turn = { id: newId(), round: state.round, cat: null, pick: null, locked: false }; step = "cat"; savePending(null); }
function savePending(v) { try { v ? sessionStorage.setItem(PENDING, JSON.stringify(v)) : sessionStorage.removeItem(PENDING); } catch { /* โหมดส่วนตัว */ } }
function loadPending() { try { return JSON.parse(sessionStorage.getItem(PENDING)); } catch { return null; } }

function show(name) {
  document.querySelectorAll(".view").forEach(v => { v.hidden = v.id !== "v-" + name; });
  document.body.dataset.view = name;
}
function wait(title, text, switchable = false) {
  $("#wait-t").textContent = title; $("#wait-p").textContent = text; $("#wait-out").hidden = !switchable; show("wait");
}

function render() {
  const r = route();
  syncCounts();
  $("#strip").hidden = !(r === "vote" && isStaff() && state);
  if (r === "home") return show("home");
  if (!configured) return wait("ยังเชื่อมฐานข้อมูลไม่ได้", "กรอกค่าใน firebase-config.js ก่อน");
  if (stateError) return wait("เชื่อมต่อฐานข้อมูลไม่ได้", "เช็กอินเทอร์เน็ต แล้วโหลดหน้านี้ใหม่");
  if (state === undefined || !authReady) return wait("กำลังเชื่อมต่อ…", "");
  if (r === "results") {
    if (!state?.announced) return wait("ยังไม่ประกาศผล", "ผลคะแนนจะขึ้นที่หน้านี้ทันทีเมื่อกรรมการประกาศ");
    if (!counts) return wait("กำลังโหลดผล…", "");
    renderResults(); return show("results");
  }
  if (!user) return show("login");
  if (!isStaff()) return wait("บัญชีนี้ยังเปิดโหวตไม่ได้", roleProblem(user, role, "โหวต"), true);
  if (!state) return wait("ยังไม่ได้เริ่มระบบ", "ให้ผู้ดูแลเปิดหน้า admin.html แล้วกดเริ่มต้นระบบ");
  if (step === "thanks" && turn?.round === state.round) return show("thanks");
  if (!state.votingOpen) { closeConfirm(); return wait("ปิดรับโหวตอยู่", "หน้านี้จะเปิดเองเมื่อผู้ดูแลเปิดรับโหวต"); }
  if (!turn || turn.round !== state.round) {
    const p = loadPending();
    newTurn(); closeConfirm();
    if (p && p.round === state.round && byId[p.pick]) { turn = { ...p, locked: true }; step = "list"; savePending(turn); }
  }
  if (step === "list") { renderList(); show("list"); if (turn.locked && !busy && $("#confirm").hidden) ask("รายการนี้ส่งค้างอยู่ กดส่งอีกครั้งได้เลย ระบบจะไม่นับซ้ำ"); }
  else show("cat");
}

// ---------- คะแนนสด ----------
function syncCounts() {
  const want = configured && authReady && state && (route() === "vote" ? isStaff() : route() === "results" && state.announced) ? `${state.round}|${user?.uid}|${role}` : "";
  if (want === countsKey) return;
  countsKey = want; stopCounts?.(); stopCounts = null; counts = null; online = false;
  if (want) stopCounts = watchCounts(state.round, (c, ok) => {
    const old = counts; counts = c; online = ok; drawStrip(old);
    if (!$("#peek").hidden) drawPeek();
    if (route() === "results") render();
  }, () => { online = false; countsKey = ""; drawStrip(); });
}
function drawStrip(old) {
  const col = cat => `<span class="col"><b>${counts ? total(counts, cat) : "–"}</b>${CANDIDATES[cat].map(c => {
    const n = counts?.[c.id] || 0;
    return `<i class="${n ? "on" : ""}${old && n > (old[c.id] || 0) ? " new" : ""}">${n}</i>`;
  }).join("")}</span>`;
  const el = $("#strip"); el.classList.toggle("off", !online); el.innerHTML = col("teacher") + col("student");
}
function drawPeek() {
  const col = cat => `<div><h3>${LABEL[cat]} รวม ${total(counts || {}, cat)}</h3><ol>${CANDIDATES[cat].map(c => `<li><span>${c.name}</span><b>${counts?.[c.id] || 0}</b></li>`).join("")}</ol></div>`;
  $("#peek-b").innerHTML = `<p class="${online ? "" : "msg"}">${online ? "เชื่อมต่ออยู่ คะแนนเป็นปัจจุบัน" : "ขาดการเชื่อมต่อ คะแนนอาจยังไม่ล่าสุด"}</p><div class="peek">${col("teacher")}${col("student")}</div>`;
}
let hold, peekTimer;
function openPeek() { drawPeek(); openModal($("#peek")); clearTimeout(peekTimer); peekTimer = setTimeout(closePeek, 15000); }
function closePeek() { clearTimeout(peekTimer); $("#peek").hidden = true; }
$("#strip").addEventListener("pointerdown", () => { clearTimeout(hold); hold = setTimeout(openPeek, 800); });
["pointerup", "pointerleave", "pointercancel"].forEach(e => $("#strip").addEventListener(e, () => clearTimeout(hold)));
$("#strip").addEventListener("contextmenu", e => e.preventDefault());
$("#strip").addEventListener("keydown", e => { if (e.key === "Enter") openPeek(); });
$("#peek-x").onclick = closePeek;

// ---------- เลือกและโหวต ----------
function renderList() {
  $("#list-t").textContent = "ประเภท" + LABEL[turn.cat];
  $("#grid").innerHTML = CANDIDATES[turn.cat].map(c => `<button data-id="${c.id}" aria-pressed="${turn.pick === c.id}" ${turn.locked ? "disabled" : ""}>${c.name}</button>`).join("");
  $("#picked").innerHTML = turn.pick ? `กำลังเลือก <b>${byId[turn.pick].name}</b>` : "แตะชื่อที่อยากโหวต";
  $("#ask").disabled = !turn.pick; $("#back").disabled = turn.locked;
}
document.querySelectorAll("[data-cat]").forEach(b => { b.onclick = () => { turn.cat = b.dataset.cat; turn.pick = null; step = "list"; render(); scrollTo(0, 0); }; });
$("#back").onclick = () => { step = "cat"; turn.pick = null; render(); };
$("#grid").onclick = e => { const b = e.target.closest("[data-id]"); if (!b || turn.locked) return; turn.pick = b.dataset.id; renderList(); $(`#grid [data-id="${turn.pick}"]`).focus({ preventScroll: true }); };
$("#ask").onclick = () => ask("");
function ask(msg) {
  $("#cf-n").textContent = byId[turn.pick].name; $("#cf-c").textContent = "ประเภท" + LABEL[turn.cat];
  $("#cf-m").textContent = msg; setBusy(false); openModal($("#confirm"));
}
function closeConfirm() { $("#confirm").hidden = true; }
function setBusy(v) {
  busy = v; $("#cf-yes").disabled = v; $("#cf-no").disabled = v; $("#cf-no").hidden = !!turn?.locked && !v;
  $("#cf-yes").textContent = v ? "กำลังบันทึก…" : turn?.locked ? "ส่งอีกครั้ง" : "ยืนยันโหวต";
}
$("#cf-no").onclick = closeConfirm;
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code: "timeout" }), ms))]);

// เลขบัตร (t.id) เดียวกันบันทึกได้ครั้งเดียว ส่งซ้ำกี่ครั้งก็นับ 1 คะแนน
function send(t) {
  const vote = doc(db, "rounds", String(t.round), "votes", t.id), tally = doc(db, "rounds", String(t.round), "tallies", t.pick);
  return runTransaction(db, async tx => {
    const v = await tx.get(vote);
    if (v.exists()) return;
    const c = await tx.get(tally);
    tx.set(vote, { candidateId: t.pick, category: t.cat, by: user.uid, at: serverTimestamp() });
    tx.set(tally, { count: (c.exists() ? c.data().count : 0) + 1, category: t.cat, lastBallot: t.id });
  });
}
async function saved(t) { try { return (await limit(getDoc(doc(db, "rounds", String(t.round), "votes", t.id)), 5000)).exists(); } catch { return null; } }
$("#cf-yes").onclick = async () => {
  if (busy) return;
  const t = turn; t.locked = true; savePending(t); setBusy(true); $("#cf-m").textContent = "";
  let ok = true, code = "";
  try { await limit(send(t), 15000); } catch (e) { code = e.code; console.error(e); ok = await saved(t); }
  busy = false;
  if (turn !== t) return;
  if (ok) {
    savePending(null); step = "thanks"; closeConfirm();
    $("#thanks-p").textContent = `คุณโหวตให้ ${byId[t.pick].name} (${LABEL[t.cat]})`;
    render(); confetti(); $("#next").focus({ preventScroll: true });
  } else if (code === "permission-denied" && ok === false) {
    t.locked = false; savePending(null); setBusy(false); renderList();
    $("#cf-m").textContent = "ยังไม่ได้บันทึก: ระบบอาจเพิ่งปิดรับโหวต หรือบัญชีนี้ไม่มีสิทธิ์ แจ้งผู้ดูแล";
  } else {
    setBusy(false); renderList();
    $("#cf-m").textContent = "ยังไม่ได้รับการยืนยันว่าบันทึกแล้ว เช็กอินเทอร์เน็ต แล้วกดส่งอีกครั้ง ระบบจะไม่นับซ้ำ";
  }
};
$("#next").onclick = () => { document.querySelector(".confetti")?.remove(); newTurn(); render(); scrollTo(0, 0); };

function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div"); box.className = "confetti";
  box.innerHTML = Array.from({ length: 60 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${["#d3222f", "#e6c06a", "#1f9254", "#fffaf0"][i % 4]};animation-delay:${Math.random() * .7}s;--x:${Math.random() * 160 - 80}px"></i>`).join("");
  document.body.append(box); setTimeout(() => box.remove(), 4500);
}
function renderResults() {
  const win = cat => {
    const w = rank(counts, cat).filter(r => r.rank === 1 && r.count);
    return `<div class="winner"><img src="assets/${cat === "teacher" ? "santa" : "elf"}.svg" alt=""><p>${w.length > 1 ? "ผู้ชนะร่วม" : "ผู้ชนะ"}ประเภท${LABEL[cat]}</p><h3>${w.map(r => r.name).join(" และ ") || "ยังไม่มีคะแนน"}</h3>${w.length ? `<p>${w[0].count} คะแนน</p>` : ""}</div>`;
  };
  $("#results").innerHTML = `<div class="winners">${win("teacher")}${win("student")}</div><div class="boards">${board(counts, "teacher")}${board(counts, "student")}</div>`;
}

document.querySelectorAll("[data-go]").forEach(b => { b.onclick = () => { location.hash = b.dataset.go === "home" ? "" : b.dataset.go; scrollTo(0, 0); }; });
$("#wait-out").onclick = logout;
addEventListener("hashchange", () => { closeConfirm(); closePeek(); render(); });
snow(); drawStrip();
if (configured) {
  bindLogin($("#login"));
  watchState(s => { state = s; stateError = false; render(); }, e => { console.error(e); stateError = true; render(); });
  watchRole((u, r) => { user = u; role = r; authReady = true; render(); });
} else $("#setup").hidden = false;
render();
