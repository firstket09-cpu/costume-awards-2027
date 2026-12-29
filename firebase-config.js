// ============================================================
//  จุดเดียวที่ต้องกรอกเอง: วางค่าจาก Firebase Console แทนทั้งก้อน
//  Project settings (รูปเฟือง) > General > Your apps > Web app > Config
//  ค่าเหล่านี้เป็นค่าสาธารณะ ไม่ใช่รหัสลับ (ความปลอดภัยอยู่ที่ firestore.rules)
//  ห้ามวาง Service Account key หรือรหัสผ่านในไฟล์นี้
// ============================================================
export const firebaseConfig = {
  apiKey: "PASTE_HERE",
  authDomain: "PASTE_HERE",
  projectId: "PASTE_HERE",
  storageBucket: "PASTE_HERE",
  messagingSenderId: "PASTE_HERE",
  appId: "PASTE_HERE"
};
