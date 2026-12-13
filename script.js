/* =========================================================
   สลับธีมสว่าง/มืด
   ========================================================= */
const root = document.documentElement;
const themeToggle = document.getElementById('themeToggle');
let savedTheme = null;
try { savedTheme = localStorage.getItem('cafq-theme'); } catch (e) {}
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
    try { localStorage.setItem('cafq-theme', theme); } catch (e) {}
}
applyTheme(savedTheme || (prefersDark ? 'dark' : 'light'));

themeToggle.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
});

/* =========================================================
   จัดการช่องพิมพ์เวลานัดรับ (กรอกตัวเลขเอง)
   ========================================================= */
const hourInput = document.getElementById('timeHour');
const minuteInput = document.getElementById('timeMinute');
const timeInput = document.getElementById('time');

function setupTimeInputs() {
    if (!hourInput || !minuteInput || !timeInput) return;

    [hourInput, minuteInput].forEach(el => {
        el.addEventListener('input', () => {
            el.value = el.value.replace(/\D/g, '').slice(0, 2);
            updateTimeValue();
        });
        el.addEventListener('blur', () => {
            if (el.value.length === 1) {
                el.value = '0' + el.value;
                updateTimeValue();
            }
        });
    });

    hourInput.addEventListener('input', () => {
        if (hourInput.value.length === 2) minuteInput.focus();
    });
}
setupTimeInputs();

function updateTimeValue() {
    if (!hourInput || !minuteInput || !timeInput) return;
    const h = hourInput.value.padStart(2, '0');
    const m = minuteInput.value.padStart(2, '0');
    timeInput.value = (hourInput.value !== '' && minuteInput.value !== '') ? `${h}:${m}` : '';
}

/* =========================================================
   ส่งฟอร์มไป Google Apps Script
   ========================================================= */
const GAS_URL = "https://script.google.com/macros/s/AKfycbydqfD7CSq49SGzqXC1SeCLEBJnXGFhzu0BBTzL1zA1RQP5Fj7GKUeRK-W70UqipZ-I/exec";

const orderForm = document.getElementById('orderForm');
const submitBtn = document.getElementById('submitBtn');
const statusAlert = document.getElementById('statusAlert');

/* ---------- รายชื่อร้านและเวลาเปิดปิด ---------- */
const shopSelect = document.getElementById('shop');
let shops = [];

function applyHours() {
    const shop = shops.find(s => s.id === shopSelect.value);
    timeInput.min = shop ? shop.open : '';
    timeInput.max = shop ? shop.close : '';
}
shopSelect.addEventListener('change', applyHours);

orderForm.addEventListener('reset', () => {
    setTimeout(() => {
        timeInput.value = '';
        applyHours();
    }, 0);
});

async function loadShops() {
    try {
        const result = await (await fetch(GAS_URL + "?action=getShops")).json();
        shops = result.data.filter(s => s.active);
        if (!shops.length) throw new Error("no shops");
        shopSelect.innerHTML = '';
        shopSelect.add(new Option('-- เลือกร้านค้า --', ''));
        shops.forEach(s => shopSelect.add(new Option(s.open && s.close ? `${s.name} (${s.open}-${s.close})` : s.name, s.id)));
        const wanted = new URLSearchParams(location.search).get('shop');
        if (shops.some(s => s.id === wanted)) shopSelect.value = wanted;
        shopSelect.disabled = false;
        applyHours();
    } catch (err) {
        console.error(err);
        shopSelect.options[0].text = 'โหลดรายชื่อร้านไม่ได้ กำลังลองใหม่...';
        setTimeout(loadShops, 5000);
    }
}
loadShops();

orderForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (GAS_URL === "YOUR_WEB_APP_URL_HERE") {
        showAlert("กรุณาใส่ URL ของ Google Apps Script ในไฟล์ script.js ก่อนใช้งาน", "error");
        return;
    }

    // ตัดช่องว่างก่อนตรวจ และเติม 0 ข้างหน้าเวลาให้ครบ 2 หลัก
    orderForm.querySelectorAll('input[type="text"], textarea').forEach(el => { el.value = el.value.trim(); });
    if (hourInput.value.length === 1) hourInput.value = '0' + hourInput.value;
    if (minuteInput.value.length === 1) minuteInput.value = '0' + minuteInput.value;
    updateTimeValue();

    if (shopSelect.disabled || !orderForm.reportValidity()) return;

    // ตรวจสอบช่วงตัวเลขชั่วโมงและนาที
    const hNum = Number(hourInput.value);
    const mNum = Number(minuteInput.value);
    if (hNum < 0 || hNum > 23 || mNum < 0 || mNum > 59) {
        showAlert("⚠️ กรุณากรอกเวลาให้ถูกต้อง (ชั่วโมง 00-23, นาที 00-59)", "error");
        hourInput.focus();
        return;
    }

    // ตรวจสอบเวลาเปิด-ปิดของร้าน
    const timeVal = timeInput.value;
    if ((timeInput.min && timeVal < timeInput.min) || (timeInput.max && timeVal > timeInput.max)) {
        showAlert(`⚠️ เวลานัดรับต้องอยู่ระหว่าง <b>${timeInput.min} - ${timeInput.max}</b> น.`, "error");
        hourInput.focus();
        return;
    }

    submitBtn.disabled = true;
    statusAlert.style.display = "none";

    const payload = {
        action: "order",
        shop: shopSelect.value,
        firstName: document.getElementById('firstName').value.trim(),
        lastName: document.getElementById('lastName').value.trim(),
        room: document.getElementById('room').value.trim(),
        time: timeVal,
        food: document.getElementById('food').value.trim(),
        details: document.getElementById('details').value.trim()
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    try {
        const response = await fetch(GAS_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        const result = await response.json();

        if (result.status === "success") {
            showAlert(`✅ สั่งอาหารเรียบร้อย!<br>รหัสออเดอร์: <b>${result.orderId}</b>`, "success");
            orderForm.reset();
        } else {
            showAlert(`❌ เกิดข้อผิดพลาด: ${result.message}`, "error");
        }
    } catch (err) {
        console.error(err);
        showAlert("⚠️ ยืนยันการสั่งอาหารไม่ได้ กรุณาสอบถามร้านค้าก่อนกดสั่งซ้ำ", "error");
    } finally {
        clearTimeout(timer);
        submitBtn.disabled = false;
    }
});

function showAlert(message, type) {
    statusAlert.innerHTML = message;
    statusAlert.className = type === "success" ? "alert-success" : "alert-error";
    statusAlert.style.display = "block";
}