import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, onSnapshot } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const T = ["ผอ.", "รองผอ.", "ครูอ้อย", "ครูแนน", "ครูชื่น", "ครูเพียง", "ครูยุ้ย", "ครูอ๊อฟ", "ครูโมท", "ครูป๋อง", "ครูธูป", "ครูพรวิไล", "ครูนิก", "ครูแอม", "ครูวาส", "ครูไข่", "ครูอ้อ", "ครูปาริชาดา", "ครูตั้ม", "ครูนุ่น", "ครูเท่", "ครูหมิว", "ครูเครือ"];
const S = ["ครูภูมิใจ", "ครูตะหลิว", "ครูโบนัส", "ครูบอส", "ครูเปียโน", "ครูเพิ่ม", "ครูนิ่ม", "ครูหมิว", "ครูต้าหญิง", "ครูต้าชาย", "ครูบะหมี่", "ครูจ๋า", "ครูมัดหมี่", "ครูมิ้ง", "ครูโด้", "ครูไฟท์", "ครูเนย", "ครูก้อย"];
const make = (names, p, category) => names.map((name, i) => ({ id: p + String(i + 1).padStart(2, "0"), name, category }));
// รหัส t22 = ครูหมิว (คุณครู), s08 = ครูหมิว (ครูนักศึกษา) คนละคน คนละคะแนน
export const CANDIDATES = { teacher: make(T, "t", "teacher"), student: make(S, "s", "student") };
export const LABEL = { teacher: "คุณครู", student: "ครูนักศึกษา" };
export const byId = Object.fromEntries([...CANDIDATES.teacher, ...CANDIDATES.student].map(c => [c.id, c]));

export const $ = s => document.querySelector(s);
export const configured = !Object.values(firebaseConfig).some(v => !v || v === "PASTE_HERE");
const app = configured ? initializeApp(firebaseConfig) : null;
export const auth = app && getAuth(app);
export const db = app && getFirestore(app);
export const stateRef = db && doc(db, "config", "state");

export const total = (counts, cat) => CANDIDATES[cat].reduce((n, c) => n + (counts[c.id] || 0), 0);
// อันดับร่วมแบบ 1, 1, 3
export function rank(counts, cat) {
  const rows = CANDIDATES[cat].map(c => ({ ...c, count: counts[c.id] || 0 })).sort((a, b) => b.count - a.count);
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].count === r.count ? rows[i - 1].rank : i + 1; });
  return rows;
}
export function board(counts, cat) {
  const rows = rank(counts, cat), max = Math.max(1, rows[0].count);
  return `<section class="board"><h2>${LABEL[cat]}</h2><p class="board-total">ผู้โหวตทั้งหมด <b>${total(counts, cat)}</b> คน</p><ol>${rows.map(r => {
    const medal = r.count > 0 && r.rank <= 3;
    const tied = r.count > 0 && rows.filter(x => x.rank === r.rank).length > 1;
    return `<li class="${medal ? "medal m" + r.rank : ""}"><span class="rk">${r.count ? r.rank : "–"}</span><span class="nm">${r.name}${tied && medal ? " <small>อันดับร่วม</small>" : ""}<i style="width:${r.count / max * 100}%"></i></span><b class="ct">${r.count}</b></li>`;
  }).join("")}</ol></section>`;
}
export function watchState(cb, err) {
  return onSnapshot(stateRef, s => cb(s.exists() ? s.data() : null), err);
}
export function watchCounts(round, cb, err) {
  return onSnapshot(collection(db, "rounds", String(round), "tallies"), { includeMetadataChanges: true }, s => {
    const counts = {};
    s.forEach(d => { counts[d.id] = d.data().count; });
    cb(counts, !s.metadata.fromCache);
  }, err);
}
// cb(user, role) โดย role = "admin" | "kiosk" | null (ยังไม่มีสิทธิ์) | "error" (อ่านสิทธิ์ไม่ได้)
export function watchRole(cb) {
  return onAuthStateChanged(auth, async user => {
    if (!user) return cb(null, null);
    let role;
    try { const d = await getDoc(doc(db, "staff", user.uid)); role = d.exists() ? d.data().role : null; }
    catch (e) { console.error(e); role = "error"; }
    if (auth.currentUser && auth.currentUser.uid === user.uid) cb(user, role);
  });
}
export const logout = () => signOut(auth);
export function bindLogin(form) {
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = form.querySelector("button"), msg = form.querySelector(".msg");
    btn.disabled = true; msg.textContent = "กำลังเข้าสู่ระบบ…";
    try { await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value); msg.textContent = ""; form.reset(); }
    catch (err) {
      msg.textContent = {
        "auth/network-request-failed": "ต่ออินเทอร์เน็ตไม่ได้ เช็ก Wi-Fi แล้วลองใหม่",
        "auth/too-many-requests": "ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่",
        "auth/operation-not-allowed": "ยังไม่ได้เปิด Email/Password ใน Firebase Authentication",
        "auth/invalid-credential": "อีเมลหรือรหัสผ่านไม่ถูกต้อง"
      }[err.code] || "เข้าสู่ระบบไม่ได้ (" + err.code + ")";
    }
    btn.disabled = false;
  });
}
export function roleProblem(user, role, need) {
  if (role === "error") return "อ่านสิทธิ์ไม่ได้ เช็กอินเทอร์เน็ต และเช็กว่าวาง firestore.rules แล้ว จากนั้นโหลดหน้านี้ใหม่";
  return `บัญชี ${user.email} ยังไม่มีสิทธิ์${need} ให้สร้างเอกสารใน Firestore: collection "staff", Document ID "${user.uid}", field "role" (string)`;
}
export function openModal(el) { el.hidden = false; el.querySelector("[data-focus]")?.focus(); }
export function snow() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div"); box.className = "snow"; box.setAttribute("aria-hidden", "true");
  box.innerHTML = Array.from({ length: 22 }, () => `<i style="left:${Math.random() * 100}%;--s:${3 + Math.random() * 6}px;animation-duration:${9 + Math.random() * 10}s;animation-delay:-${Math.random() * 19}s"></i>`).join("");
  document.body.prepend(box);
}
