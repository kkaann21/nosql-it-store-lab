// Firebase SDK: ใช้เวอร์ชันเดียวกันทั้งโปรเจกต์
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";

import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  getDocs,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

// 1. Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyAE0MapjHPMjT6r8OvkFiX0ndpG7_f5Sn8",
  authDomain: "it-store-lab-dc331.firebaseapp.com",
  projectId: "it-store-lab-dc331",
  storageBucket: "it-store-lab-dc331.firebasestorage.app",
  messagingSenderId: "442196429866",
  appId: "1:442196429866:web:85c14e5a4aa3cb811e0753"
};

// 2. Initialize Firebase, Firestore และ Authentication
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const productsCol = collection(db, "products");

// เก็บข้อมูลและ Listener
let allDocs = [];
let unsubscribe = null;

// ฟังก์ชันแสดงข้อความแจ้งเตือน
function showError(title, error) {
  console.error(title, error);
  Swal.fire(title, error?.message || "กรุณาลองใหม่อีกครั้ง", "error");
}

// ป้องกัน HTML ที่ผู้ใช้กรอกไม่ให้ถูกตีความเป็นแท็ก HTML
function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = String(value ?? "");
  return div.innerHTML;
}

// 3. LOGIN
const loginForm = document.getElementById("loginForm");
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  const button = document.getElementById("btnLogin");

  button.disabled = true;
  button.textContent = "กำลังเข้าสู่ระบบ...";

  try {
    await signInWithEmailAndPassword(auth, email, password);
    loginForm.reset();
    // onAuthStateChanged จะตรวจพบสถานะและแสดงหน้าจัดการสินค้า
  } catch (error) {
    let message = "กรุณาตรวจสอบ Email และ Password แล้วลองอีกครั้ง";
    if (error.code === "auth/invalid-credential" || error.code === "auth/wrong-password" || error.code === "auth/user-not-found") {
      message = "Email หรือ Password ไม่ถูกต้อง";
    } else if (error.code === "auth/too-many-requests") {
      message = "มีการลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่";
    } else if (error.code === "auth/network-request-failed") {
      message = "เชื่อมต่อเครือข่ายไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต";
    }
    console.error("Login error:", error);
    Swal.fire("เข้าสู่ระบบไม่สำเร็จ", message, "error");
  } finally {
    button.disabled = false;
    button.textContent = "เข้าสู่ระบบ";
  }
});

// 4. LOGOUT
 document.getElementById("btnLogout").addEventListener("click", async () => {
  const result = await Swal.fire({
    title: "ต้องการออกจากระบบหรือไม่?",
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "ออกจากระบบ",
    cancelButtonText: "ยกเลิก"
  });

  if (!result.isConfirmed) return;

  try {
    await signOut(auth);
    // onAuthStateChanged จะหยุด Listener และกลับไปหน้า Login
  } catch (error) {
    showError("ออกจากระบบไม่สำเร็จ", error);
  }
});

// 5. ตรวจสอบสถานะผู้ใช้ และควบคุมการอ่าน Firestore
onAuthStateChanged(auth, (user) => {
  const loginSection = document.getElementById("loginSection");
  const appSection = document.getElementById("appSection");

  if (user) {
    // Login แล้ว: ซ่อน Login และแสดงระบบจัดการสินค้า
    loginSection.classList.add("hidden");
    appSection.classList.remove("hidden");
    document.getElementById("currentUser").textContent = user.email || "ผู้ใช้งาน";

    // เริ่มฟังข้อมูลเฉพาะเมื่อ Login แล้ว และป้องกันการสร้าง Listener ซ้ำ
    if (!unsubscribe) {
      const productsQuery = query(productsCol, orderBy("created_at", "desc"));

      unsubscribe = onSnapshot(productsQuery, (snapshot) => {
        allDocs = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
        renderDocuments();
      }, (error) => {
        console.error("Firestore listener error:", error);
        document.getElementById("docList").innerHTML = `
          <div class="card rounded-2xl p-6 text-center text-rose-600">
            โหลดข้อมูลไม่สำเร็จ: ${escapeHtml(error.message)}
          </div>`;
      });
    }
  } else {
    // ยังไม่ได้ Login หรือ Logout: หยุดฟังข้อมูลทันที
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    allDocs = [];
    loginSection.classList.remove("hidden");
    appSection.classList.add("hidden");
    document.getElementById("currentUser").textContent = "";
    document.getElementById("docCount").textContent = "0";
    document.getElementById("docList").innerHTML = "";
  }
}, (error) => {
  showError("ตรวจสอบสถานะผู้ใช้ไม่สำเร็จ", error);
});

// 6. READ: แสดงและค้นหาสินค้า
function renderDocuments() {
  const keyword = document.getElementById("searchInput").value.trim().toLowerCase();
  const filtered = allDocs.filter((item) =>
    String(item.name || "").toLowerCase().includes(keyword) ||
    String(item.category || "").toLowerCase().includes(keyword)
  );

  document.getElementById("docCount").textContent = filtered.length;
  const container = document.getElementById("docList");

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="card rounded-2xl p-10 text-center text-slate-400">
        ยังไม่มีข้อมูลใน Collection <code>products</code> หรือไม่พบสินค้าที่ค้นหา
        <br>กดปุ่ม <strong>โหลดข้อมูลตัวอย่าง</strong> เพื่อเริ่มต้น
      </div>`;
    return;
  }

  container.innerHTML = filtered.map((item) => `
    <div class="card rounded-2xl p-5 shadow-sm hover:shadow-md transition">
      <div class="flex justify-between items-start gap-4">
        <div class="min-w-0">
          <span class="text-xs px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">
            ${escapeHtml(item.category)}
          </span>
          <h3 class="text-lg font-semibold text-slate-800 mt-1 break-words">${escapeHtml(item.name)}</h3>
          <p class="text-indigo-600 font-semibold">${Number(item.price || 0).toLocaleString("th-TH")} บาท</p>
        </div>
        <div class="flex flex-wrap gap-2 shrink-0">
          <button data-action="edit" data-id="${escapeHtml(item.id)}"
            class="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-medium transition">
            แก้ราคา
          </button>
          <button data-action="delete" data-id="${escapeHtml(item.id)}"
            class="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-medium transition">
            ลบ
          </button>
        </div>
      </div>
      <details class="mt-3">
        <summary class="text-xs text-slate-500 cursor-pointer hover:text-indigo-600">
          ดูโครงสร้าง JSON Document (Document ID: ${escapeHtml(item.id)})
        </summary>
        <pre class="mt-2 p-3 rounded-xl bg-slate-800 text-emerald-300 text-xs overflow-x-auto">${escapeHtml(JSON.stringify(item, null, 2))}</pre>
      </details>
    </div>
  `).join("");
}

// 7. CREATE: เพิ่มสินค้า
 document.getElementById("productForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = document.getElementById("name").value.trim();
  const category = document.getElementById("category").value.trim();
  const price = Number(document.getElementById("price").value);
  const specsRaw = document.getElementById("specs").value.trim();

  if (!Number.isFinite(price) || price < 0) {
    Swal.fire("ราคาไม่ถูกต้อง", "กรุณากรอกราคาเป็นตัวเลขตั้งแต่ 0 ขึ้นไป", "warning");
    return;
  }

  let specs = {};
  if (specsRaw) {
    try {
      specs = JSON.parse(specsRaw);
      if (specs === null || Array.isArray(specs) || typeof specs !== "object") {
        throw new Error("specs ต้องเป็น JSON object เช่น {\"ram\":\"8GB\"}");
      }
    } catch (error) {
      Swal.fire("รูปแบบ JSON ไม่ถูกต้อง", error.message || "กรุณาตรวจสอบเครื่องหมาย { } และเครื่องหมายคำพูด", "error");
      return;
    }
  }

  const button = document.getElementById("btnSaveProduct");
  button.disabled = true;

  try {
    await addDoc(productsCol, {
      name,
      category,
      price,
      specs,
      created_at: new Date().toISOString()
    });

    event.target.reset();
    document.getElementById("specs").value = '{"ram": "8GB", "ports": 4}';
    Swal.fire({ icon: "success", title: "บันทึกขึ้น Cloud แล้ว", timer: 1100, showConfirmButton: false });
  } catch (error) {
    showError("บันทึกสินค้าไม่สำเร็จ", error);
  } finally {
    button.disabled = false;
  }
});

// 8. UPDATE: แก้ไขราคาสินค้า
async function editPrice(id, currentPrice) {
  const result = await Swal.fire({
    title: "แก้ไขราคาสินค้า",
    input: "number",
    inputValue: currentPrice,
    inputLabel: "ระบุราคาใหม่ (บาท)",
    inputAttributes: { min: 0, step: "0.01" },
    showCancelButton: true,
    confirmButtonText: "บันทึก",
    cancelButtonText: "ยกเลิก",
    inputValidator: (value) => {
      if (value === "" || !Number.isFinite(Number(value)) || Number(value) < 0) {
        return "กรุณาระบุราคาเป็นตัวเลขตั้งแต่ 0 ขึ้นไป";
      }
    }
  });

  if (result.isConfirmed) {
    try {
      await updateDoc(doc(db, "products", id), {
        price: Number(result.value),
        updated_at: new Date().toISOString()
      });
      Swal.fire({ icon: "success", title: "แก้ไขราคาเรียบร้อย", timer: 1000, showConfirmButton: false });
    } catch (error) {
      showError("แก้ไขราคาไม่สำเร็จ", error);
    }
  }
}

// 9. DELETE: ลบสินค้า
async function deleteProduct(id) {
  const result = await Swal.fire({
    title: "ยืนยันการลบ?",
    text: `ต้องการลบ Document ID: ${id} หรือไม่`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#e11d48",
    confirmButtonText: "ลบเลย",
    cancelButtonText: "ยกเลิก"
  });

  if (result.isConfirmed) {
    try {
      await deleteDoc(doc(db, "products", id));
      Swal.fire({ icon: "success", title: "ลบสินค้าเรียบร้อย", timer: 1000, showConfirmButton: false });
    } catch (error) {
      showError("ลบสินค้าไม่สำเร็จ", error);
    }
  }
}

// จัดการปุ่มแก้ไข/ลบ โดยใช้ Event Delegation
 document.getElementById("docList").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const item = allDocs.find((product) => product.id === id);
  if (!item) return;

  if (button.dataset.action === "edit") {
    editPrice(id, Number(item.price || 0));
  } else if (button.dataset.action === "delete") {
    deleteProduct(id);
  }
});

// 10. โหลดข้อมูลตัวอย่าง
 document.getElementById("btnSeed").addEventListener("click", async () => {
  const result = await Swal.fire({
    title: "โหลดข้อมูลตัวอย่าง?",
    text: "ระบบจะเพิ่มสินค้า 3 รายการลงใน Collection products",
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "เพิ่มข้อมูล",
    cancelButtonText: "ยกเลิก"
  });
  if (!result.isConfirmed) return;

  const samples = [
    {
      name: "ESP32-S3 DevKit",
      category: "Microcontroller",
      price: 350,
      tags: ["iot", "wifi", "bluetooth"],
      specs: { cpu: "Dual-Core", flash: "16MB" },
      created_at: new Date(Date.now() - 2000).toISOString()
    },
    {
      name: "Raspberry Pi 5 8GB",
      category: "SBC",
      price: 3200,
      tags: ["linux", "ai", "edge"],
      specs: { ram: "8GB", ports: 4, pcie: true },
      created_at: new Date(Date.now() - 1000).toISOString()
    },
    {
      name: "Mechanical Keyboard",
      category: "Accessory",
      price: 1890,
      tags: ["gaming", "rgb"],
      specs: { switch: "Red", layout: "75%", wireless: true },
      created_at: new Date().toISOString()
    }
  ];

  try {
    const batch = writeBatch(db);
    samples.forEach((item) => batch.set(doc(productsCol), item));
    await batch.commit();
    Swal.fire({ icon: "success", title: "เพิ่มข้อมูลตัวอย่าง 3 รายการแล้ว", timer: 1200, showConfirmButton: false });
  } catch (error) {
    showError("เพิ่มข้อมูลตัวอย่างไม่สำเร็จ", error);
  }
});

// 11. ล้างข้อมูลทั้งหมดใน Collection products
 document.getElementById("btnClear").addEventListener("click", async () => {
  const result = await Swal.fire({
    title: "ล้างข้อมูลทั้งหมดใน Collection?",
    text: "ข้อมูลทั้งหมดใน products บน Firestore จะถูกลบ ไม่สามารถกู้คืนจากหน้านี้ได้",
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#e11d48",
    confirmButtonText: "ยืนยันลบทั้งหมด",
    cancelButtonText: "ยกเลิก"
  });

  if (!result.isConfirmed) return;

  try {
    const snapshot = await getDocs(productsCol);
    const docs = snapshot.docs;

    // Firestore batch รองรับได้ไม่เกิน 500 operations ต่อ batch
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      docs.slice(i, i + 500).forEach((item) => batch.delete(item.ref));
      await batch.commit();
    }

    Swal.fire({ icon: "success", title: "ล้างข้อมูลเรียบร้อย", timer: 1100, showConfirmButton: false });
  } catch (error) {
    showError("ล้างข้อมูลไม่สำเร็จ", error);
  }
});

// 12. ค้นหาสินค้า
 document.getElementById("searchInput").addEventListener("input", renderDocuments);
