import { setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
import { $, configured, stateRef, total, board, watchState, watchCounts, watchRole, bindLogin, roleProblem, logout, openModal } from "./shared.js";
let state, user = null, role = null, ready = false, counts = null, online = false, stop = null, stopState = null, key = "";

const show = n => ["msg", "login", "dash"].forEach(x => { $("#a-" + x).hidden = x !== n; });
function msg(t, p, out = false) { $("#am-t").textContent = t; $("#am-p").textContent = p; $("#am-out").hidden = !out; show("msg"); }
function render() {
  if (!ready) return;
  const want = role === "admin" && state ? String(state.round) : "";
  if (want !== key) {
    key = want; stop?.(); stop = null; counts = null;
    if (want) stop = watchCounts(state.round, (c, ok) => { counts = c; online = ok; render(); }, e => { online = false; $("#a-err").textContent = "อ่านคะแนนไม่ได้ (" + e.code + ")"; });
  }
  if (!user) return show("login");
  if (role !== "admin") return msg("เข้าหน้านี้ไม่ได้", role === "kiosk" ? "บัญชีนี้ใช้สำหรับ iPad โหวตเท่านั้น" : roleProblem(user, role, "ผู้ดูแล"), true);
  if (state === undefined) return msg("กำลังโหลด…", "");
  const c = counts || {}, open = !!state?.votingOpen, ann = !!state?.announced;
  $("#s-vote").textContent = !state ? "ยังไม่เริ่มระบบ" : open ? "กำลังเปิดโหวต" : "ปิดโหวตอยู่";
  $("#b-vote").textContent = !state ? "เริ่มต้นระบบ" : open ? "ปิดโหวต" : "เปิดโหวต";
  $("#s-total").textContent = counts ? total(c, "teacher") + total(c, "student") + " คน" : "–";
  $("#s-net").textContent = state ? online ? "อัปเดตสด" : "ขาดการเชื่อมต่อ" : "";
  $("#s-ann").textContent = ann ? "ประกาศแล้ว" : "ยังไม่ประกาศ"; $("#b-ann").textContent = ann ? "ซ่อนผล" : "ประกาศผล"; $("#b-ann").disabled = !state;
  $("#s-round").textContent = state ? "รอบที่ " + state.round : "–"; $("#b-reset").disabled = !state || open;
  $("#b-reset").title = open ? "ปิดโหวตก่อน จึงจะรีเซ็ตได้" : "";
  $("#boards").innerHTML = board(c, "teacher") + board(c, "student"); show("dash");
}
async function save(v) {
  $("#a-err").textContent = "";
  try { await setDoc(stateRef, { votingOpen: v.votingOpen, announced: v.announced, round: v.round, updatedAt: serverTimestamp() }); }
  catch (e) { $("#a-err").textContent = "บันทึกไม่ได้ (" + e.code + ") เช็กอินเทอร์เน็ตและ firestore.rules"; }
}
let action;
function confirm(t, p, yes, fn, typed = false) {
  $("#m-t").textContent = t; $("#m-p").textContent = p; $("#m-yes").textContent = yes; $("#m-l").hidden = !typed; $("#m-i").value = ""; $("#m-yes").disabled = typed; action = fn; openModal($("#modal"));
}
$("#m-i").oninput = e => { $("#m-yes").disabled = e.target.value.trim() !== "รีเซ็ต"; };
$("#m-no").onclick = () => { $("#modal").hidden = true; };
$("#m-yes").onclick = () => { $("#modal").hidden = true; action(); };
$("#b-vote").onclick = () => {
  if (!state) return save({ votingOpen: false, announced: false, round: 1 });
  if (state.votingOpen) return confirm("ปิดโหวต?", "iPad ทุกเครื่องจะโหวตไม่ได้จนกว่าจะเปิดอีกครั้ง", "ปิดโหวต", () => save({ ...state, votingOpen: false }));
  if (state.announced) return confirm("เปิดโหวตอีกครั้ง?", "ผลที่ประกาศอยู่จะถูกซ่อน", "เปิดโหวต", () => save({ ...state, votingOpen: true, announced: false }));
  save({ ...state, votingOpen: true });
};
$("#b-ann").onclick = () => state.announced ? save({ ...state, announced: false })
  : confirm("ประกาศผลเลย?", "ระบบจะปิดโหวต และทุกคนที่มีลิงก์จะเห็นคะแนนทั้งหมด", "ประกาศผล", () => save({ ...state, votingOpen: false, announced: true }));
$("#b-reset").onclick = () => confirm("รีเซ็ตคะแนนทั้งหมด?", "คะแนนทุกคนจะกลับเป็น 0 และทุกคนโหวตใหม่ได้", "รีเซ็ตคะแนน", () => save({ votingOpen: false, announced: false, round: state.round + 1 }), true);
$("#out").onclick = $("#am-out").onclick = logout;
if (configured) {
  bindLogin($("#login"));
  stopState = watchState(s => { state = s; render(); }, e => { $("#a-err").textContent = "อ่านสถานะไม่ได้ (" + e.code + ")"; msg("เชื่อมต่อฐานข้อมูลไม่ได้", "เช็กอินเทอร์เน็ตและ firestore.rules (" + e.code + ")"); });
  watchRole((u, r) => { user = u; role = r; ready = true; render(); });
} else msg("ยังไม่ได้เชื่อม Firebase", "กรอกค่าใน firebase-config.js ก่อน (ดู README.md)");
