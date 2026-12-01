function renderCustomerPickerResults(selectId, searchId, resultsId) {
  const select = $(selectId), search = $(searchId), box = $(resultsId);
  if (!select || !search || !box) return;
  const rawQuery = (search.value || "").trim();
  if (!rawQuery) {
    box.innerHTML = '<p class="customer-picker-hint">ग्राहक का नाम, Customer ID या मोबाइल नंबर लिखें।</p>';
    return;
  }
  const normalize = value => String(value || "").toLocaleLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]/gu, "");
  const phonetic = value => {
    const clean = normalize(value);
    return /^[a-z0-9]+$/.test(clean) && clean.length >= 3
      ? clean[0] + clean.slice(1).replace(/[aeiou]/g, "") : clean;
  };
  const queryParts = rawQuery.split(/\s+/).map(normalize).filter(Boolean);
  const qKey = normalize(rawQuery), qSound = phonetic(rawQuery);
  const scored = customers.map(c => {
    const fields = [c.customer_code, c.full_name, c.contact_number, c.center_name].map(normalize).filter(Boolean);
    const allWordsMatch = queryParts.every(part => fields.some(value => value.includes(part)));
    const exactMatch = fields.some(value => value === qKey);
    const startsMatch = fields.some(value => value.startsWith(qKey));
    const containsMatch = fields.some(value => value.includes(qKey));
    const phoneticMatch = qKey.length >= 3 && fields.some(value => phonetic(value).includes(qSound));
    return { customer:c, score: exactMatch ? 4 : startsMatch ? 3 : containsMatch ? 2 : allWordsMatch || phoneticMatch ? 1 : 0 };
  }).filter(item => item.score > 0)
    .sort((a,b) => b.score-a.score || String(a.customer.full_name||"").localeCompare(String(b.customer.full_name||""), "hi"))
    .slice(0,30);
  box.innerHTML = scored.map(({customer:c}) => `<button type="button" class="customer-picker-option" data-customer-id="${esc(c.id)}"><strong>${esc(formatCustomerId(c.customer_code))} · ${esc(c.full_name || "")}</strong><small>मोबाइल: ${esc(phone(c.contact_number) || "—")} · Center: ${esc(c.center_name || "—")}</small></button>`).join("")
    || '<p class="customer-picker-empty">कोई ग्राहक नहीं मिला। नाम के कुछ अक्षर, Customer ID या मोबाइल के आखिरी अंक आज़माएँ।</p>';
  box.querySelectorAll(".customer-picker-option").forEach(button => button.addEventListener("click", () => {
    select.value = button.dataset.customerId;
    const chosen = customers.find(c => c.id === select.value);
    search.value = chosen ? formatCustomerId(chosen.customer_code) + " · " + chosen.full_name : "";
    box.innerHTML = chosen ? `<p class="customer-picker-hint">चुना गया: <strong>${esc(chosen.full_name || "")}</strong> · ${esc(formatCustomerId(chosen.customer_code))}</p>` : "";
    select.dispatchEvent(new Event("change", {bubbles:true}));
  }));
}
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const $ = (id) => document.getElementById(id);
const money = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
const EN_ONES = ["Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
const EN_TENS = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
const HI_ONES = ["शून्य","एक","दो","तीन","चार","पाँच","छह","सात","आठ","नौ","दस","ग्यारह","बारह","तेरह","चौदह","पंद्रह","सोलह","सत्रह","अठारह","उन्नीस"];
const HI_TENS = ["","","बीस","तीस","चालीस","पचास","साठ","सत्तर","अस्सी","नब्बे"];
function underHundred(n, hindi=false) {
  const ones = hindi ? HI_ONES : EN_ONES, tens = hindi ? HI_TENS : EN_TENS;
  if (n < 20) return ones[n];
  return tens[Math.floor(n/10)] + (n%10 ? (hindi ? " " : " ") + ones[n%10] : "");
}
function underThousand(n, hindi=false) {
  if (n < 100) return underHundred(n,hindi);
  const hundreds = hindi ? "सौ" : "Hundred";
  return (hindi ? HI_ONES[numericHundreds(n)] : EN_ONES[Math.floor(n/100)]) + " " + hundreds + (n%100 ? " " + underHundred(n%100,hindi) : "");
}
function numericHundreds(n) { return Math.floor(n/100); }
function indianNumberWords(value, hindi=false) {
  let n = Math.floor(Math.abs(Number(value)||0));
  if (!n) return hindi ? "शून्य" : "Zero";
  const units = hindi ? ["","हजार","लाख","करोड़","अरब","खरब"] : ["","Thousand","Lakh","Crore","Arab","Kharab"];
  const parts = [];
  const first = n % 1000; n = Math.floor(n/1000);
  if (first) parts.unshift(underThousand(first,hindi));
  let index = 1;
  while (n > 0 && index < units.length) {
    const group = n % 100; n = Math.floor(n/100);
    if (group) parts.unshift(underHundred(group,hindi) + " " + units[index]);
    index++;
  }
  if (n > 0) return hindi ? "राशि बहुत बड़ी है" : "Amount too large";
  return parts.join(" ").trim();
}
function amountInWords(value, hindi=false) {
  const amount = Math.round((Number(value)||0) * 100) / 100;
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const prefix = hindi ? "रुपये" : "Rupees";
  let result = prefix + " " + indianNumberWords(rupees,hindi);
  if (paise) result += hindi ? " और " + indianNumberWords(paise,true) + " पैसे" : " and " + indianNumberWords(paise,false) + " Paise";
  return result + (hindi ? " मात्र" : " Only");
}

const phone = (v) => { const s = String(v ?? "").trim(); return /^\d+\.0+$/.test(s) ? s.replace(/\.0+$/, "") : s; };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function validateStaffPassword(password) {
  const value = String(password || "");
  if (value.length < 12 || value.length > 72) return "पासवर्ड 12 से 72 अक्षर का होना चाहिए।";
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value) || !/[^A-Za-z0-9]/.test(value)) return "पासवर्ड में छोटे-बड़े अक्षर, नंबर और एक विशेष चिन्ह होना चाहिए।";
  const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const common = ["password","password123","admin","admin123","welcome","welcome123","qwerty","qwerty123","letmein","iloveyou","india123","ajsf123","123456","12345678"];
  if (common.some(item => normalized.includes(item)) || /(.)\1{4,}/.test(normalized) || "abcdefghijklmnopqrstuvwxyz".includes(normalized) || "01234567890123456789".includes(normalized)) return "यह पासवर्ड बहुत आम या अनुमान लगाने में आसान है। कृपया अलग पासवर्ड चुनें।";
  return "";
}
let supabase, currentUser, profile, customers = [], loans = [], payments = [], weeklyStatuses = [], advanceLedger = [], lastReceipt = null;
let settlementCollectors = [], dailySettlements = [], receiptCancellationRequests = [];
let offlineDbPromise;
function offlineDb() {
  if (!("indexedDB" in window)) return Promise.reject(new Error("इस browser में offline storage उपलब्ध नहीं है।"));
  if (!offlineDbPromise) offlineDbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open("ajsf-offline-v1", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("snapshots")) db.createObjectStore("snapshots", {keyPath:"key"});
      if (!db.objectStoreNames.contains("paymentQueue")) db.createObjectStore("paymentQueue", {keyPath:"client_tx_id"});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return offlineDbPromise;
}
async function offlineStore(store, mode, action) {
  const db = await offlineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = action(tx.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const cacheSnapshot = (key, value) => offlineStore("snapshots", "readwrite", store => store.put({key, value, saved_at:new Date().toISOString()}));
const readSnapshot = key => offlineStore("snapshots", "readonly", store => store.get(key));
const queuePayment = row => offlineStore("paymentQueue", "readwrite", store => store.put(row));
const readPaymentQueue = () => offlineStore("paymentQueue", "readonly", store => store.getAll());
const removeQueuedPayment = id => offlineStore("paymentQueue", "readwrite", store => store.delete(id));
function updateConnectionStatus(message) {
  const el = $("connectionStatus");
  if (!el) return;
  const queued = Number(el.dataset.queued || 0);
  el.textContent = message || (navigator.onLine ? `इंटरनेट उपलब्ध · Pending Offline Payments: ${queued}` : `Offline Mode · Pending Payments: ${queued}`);
  el.classList.toggle("offline", !navigator.onLine);
  el.classList.toggle("online", navigator.onLine);
}
async function refreshConnectionStatus() {
  try {
    const queue = await readPaymentQueue();
    const mine = queue.filter(item => item.collector_id === currentUser?.id);
    const el = $("connectionStatus");
    if (el) el.dataset.queued = String(mine.length);
    updateConnectionStatus();
  } catch { updateConnectionStatus(navigator.onLine ? "इंटरनेट उपलब्ध" : "Offline Mode"); }
}
async function syncQueuedPayments() {
  if (!navigator.onLine || !currentUser) return;
  let queue;
  try { queue = await readPaymentQueue(); } catch { return; }
  for (const item of queue.filter(p => p.collector_id === currentUser.id)) {
    let { data, error } = await supabase.from("payments").insert(item.payload)
      .select("id, client_tx_id, customer_id, loan_id, collector_id, amount, paid_at, payment_mode, remarks").single();
    if (error) {
      const existing = await supabase.from("payments")
        .select("id, client_tx_id, customer_id, loan_id, collector_id, amount, paid_at, payment_mode, remarks")
        .eq("client_tx_id", item.client_tx_id).maybeSingle();
      if (!existing.error && existing.data) { data = existing.data; error = null; }
    }
    if (error) continue;
    try { await processAdvanceForPayment(data); } catch (advanceError) { console.warn("Advance ledger update pending",advanceError); }
    await removeQueuedPayment(item.client_tx_id);
    payments = payments.filter(p => p.client_tx_id !== item.client_tx_id);
    payments.unshift(data);
  }
  renderData();
  try { await cacheSnapshot(`user:${currentUser.id}`, {customers, loans, payments, weeklyStatuses, advanceLedger}); } catch {}
  await refreshConnectionStatus();
}

const paymentsByLoan = () => payments.filter(p => !p.is_reversal).reduce((m, p) => { const k = p.loan_id; if (k) m[k] = (m[k] || 0) + Number(p.amount || 0); return m; }, {});
function loanFigures(loan, paymentTotals) {
  const newPaid = paymentTotals[loan.id] || 0;
  const importedPaid = Number(loan.source_total_collected || 0);
  const collected = importedPaid + newPaid;
  const baselineOsp = loan.source_osp == null ? Math.max(0, Number(loan.loan_amount || 0) - importedPaid) : Number(loan.source_osp);
  return { collected, outstanding: Math.max(0, baselineOsp - newPaid) };
}

function openAjsfPrint(title, content, pageCss) {
  const nativePrint = window.AJSFNativeDownload;
  if (nativePrint && typeof nativePrint.printHtml === "function") {
    try {
      const result = nativePrint.printHtml(title, content, pageCss || "");
      if (result !== "OK") {
        showMessage("Print शुरू नहीं हो पाया: " + (result || "Android Print सेवा उपलब्ध नहीं है।"), "warn");
        return null;
      }
      return { native: true };
    } catch (error) {
      showMessage("Print शुरू नहीं हो पाया: " + (error?.message || String(error)), "warn");
      return null;
    }
  }
  const w = window.open("", "_blank");
  if (!w) { showMessage("Print popup block है। Browser में pop-ups allow करें।", "warn"); return null; }
  w.document.open();
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${esc(document.baseURI)}"><title>${esc(title)}</title><style>
    *{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#172923;font-family:Arial,system-ui,sans-serif}
    body{padding:7mm;font-size:10pt;line-height:1.35}
    img{max-width:100%;object-fit:contain}table{width:100%;border-collapse:collapse}thead{display:table-header-group}tr{break-inside:avoid}
    th,td{border:1px solid #cbd8d0;padding:6px;text-align:left;vertical-align:top}th{background:#edf5f0;color:#23483c}
    h1,h2,h3{color:#123f35}small{color:#60756b}
    ${pageCss}
    @media print{body{padding:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body>${content}</body></html>`);
  w.document.close();
  const printWhenReady = () => {
    const images = Array.from(w.document.images);
    Promise.all(images.map(img => img.complete ? Promise.resolve() : new Promise(resolve => { img.onload=resolve; img.onerror=resolve; })))
      .then(() => { w.focus(); w.print(); });
  };
  // Return to the AJSF page after the user prints or cancels the print dialog.
  let printStarted = false;
  const finishPrint = () => {
    if (!printStarted) return;
    try { w.close(); } catch (_) {}
    try { window.focus(); } catch (_) {}
  };
  w.addEventListener("afterprint", () => setTimeout(finishPrint, 150), { once:true });
  if (w.document.readyState === "complete") {
    printStarted = true;
    printWhenReady();
  } else {
    w.addEventListener("load", () => { printStarted = true; printWhenReady(); }, { once:true });
  }
  return w;
}

function showDownloadToast(fileName, detail = "PDF डाउनलोड पूरी हो गई है।") {
  let toast = $("ajsDownloadToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "ajsDownloadToast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.style.cssText = "position:fixed;left:16px;right:16px;bottom:calc(22px + env(safe-area-inset-bottom,0px));z-index:99999;padding:14px 16px;border-radius:14px;background:#173f32;color:#fff;box-shadow:0 8px 28px rgba(0,0,0,.24);font:600 14px/1.45 Arial,sans-serif;white-space:pre-line;text-align:left;opacity:0;transform:translateY(12px);transition:opacity .2s ease,transform .2s ease;pointer-events:none";
    document.body.appendChild(toast);
  }
  toast.textContent = "✓ " + detail + "\\n" + fileName + "\\nDownloads / AJSF Online";
  toast.style.opacity = "1";
  toast.style.transform = "translateY(0)";
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(12px)";
  }, 5500);
}
function showMessage(message, type = "info") {
  const dashboardCard = $("dashboardCard");
  const dashboardVisible = dashboardCard ? !dashboardCard.classList.contains("hidden") : false;
  const el = $(dashboardVisible ? "dashboardMessage" : "loginMessage") || $("message");
  if (!el) return;
  el.textContent = message;
  el.className = `message ${type}`;
}
function setBusy(button, busy, label = "कृपया प्रतीक्षा करें…") {
  if (!button) return;
  if (busy) { button.dataset.oldText = button.textContent; button.textContent = label; button.disabled = true; }
  else { button.textContent = button.dataset.oldText || button.textContent; button.disabled = false; }
}
function canAdmin() { return profile?.role === "admin"; }
let ajsfDutyWatchId = null;
let ajsfDutyTimer = null;
let ajsfLocationRefreshTimer = null;
let ajsfDutySessionId = null;

function ensureTrackingPanel() {
  const host = document.querySelector(".dashboard-content");
  if (!host || $("ajsTrackingPanel")) return;
  const panel = document.createElement("section");
  panel.className = "card panel hidden";
  panel.id = "ajsTrackingPanel";
  panel.innerHTML = `
    <div class="panel-head"><div><h2>AJSF Live Collector Tracking</h2></div></div>
    <div class="actions"><button type="button" id="ajsDutyStartBtn">Duty Start</button><button type="button" class="secondary" id="ajsDutyEndBtn">Duty End</button></div>
    <div class="ajs-duty-time-grid" aria-live="polite">
      <div class="ajs-duty-time"><span>IN TIME · Duty Start</span><strong id="ajsDutyInTime">—</strong></div>
      <div class="ajs-duty-time"><span>OUT TIME · Duty End</span><strong id="ajsDutyOutTime">—</strong></div>
    </div>
    <p id="ajsDutyStatus" class="message" role="status">Duty स्थिति जाँची जा रही है…</p>
    <div id="ajsSuperAdminTracking" class="hidden"><h3>सभी Admin और Collector की Live Location</h3><p class="small muted">केवल अधिकृत Super Admin इस सूची और 30-दिन की लोकेशन हिस्ट्री को देख सकता है।</p><div id="ajsTrackingRows" class="tablewrap"></div><details class="ajs-tracking-details"><summary>30-दिन की लोकेशन हिस्ट्री</summary><div id="ajsTrackingHistoryRows" class="tablewrap ajs-tracking-history-table"></div></details><details class="ajs-tracking-details"><summary>Duty Start / End हिस्ट्री</summary><div id="ajsDutyHistoryRows" class="tablewrap ajs-tracking-history-table"></div></details></div>`;
  host.prepend(panel);
  $("ajsDutyStartBtn").addEventListener("click", startAjsfDuty);
  $("ajsDutyEndBtn").addEventListener("click", endAjsfDuty);
}

function stopAjsfDutyWatch() {
  if (ajsfDutyWatchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(ajsfDutyWatchId);
  ajsfDutyWatchId = null;
  if (ajsfDutyTimer) clearInterval(ajsfDutyTimer);
  ajsfDutyTimer = null;
  if (ajsfLocationRefreshTimer) clearInterval(ajsfLocationRefreshTimer);
  ajsfLocationRefreshTimer = null;
}

function sendAjsfDutyLocation(position) {
  if (!ajsfDutySessionId || !currentUser) return;
  const { latitude, longitude, accuracy } = position.coords;
  supabase.rpc("ajs_record_duty_location", {
    p_latitude: latitude, p_longitude: longitude, p_accuracy_m: accuracy
  }).then(({error}) => {
    if (error) $("ajsDutyStatus").textContent = "लोकेशन सेव नहीं हुई: " + error.message;
    else $("ajsDutyStatus").textContent = "Duty चालू है · आखिरी GPS अपडेट: " + new Date().toLocaleTimeString("hi-IN");
  });
}

async function startAjsfDuty() {
  const btn = $("ajsDutyStartBtn");
  if (!currentUser || !navigator.geolocation) return showMessage("इस डिवाइस में GPS सुविधा उपलब्ध नहीं है।", "error");
  setBusy(btn,true,"GPS अनुमति जाँची जा रही है…");
  try {
    const {data: sessionData} = await supabase.auth.getSession();
    if (!sessionData?.session?.access_token) throw new Error("Login session समाप्त हो गया है।");
    const {data: sessionId,error} = await supabase.rpc("ajs_start_duty");
    if (error) throw error;
    ajsfDutySessionId = sessionId;
    await loadAjsfDutyState();
    navigator.geolocation.getCurrentPosition(
      position => {
        sendAjsfDutyLocation(position);
        if (window.AJSFNativeTracking?.startTracking) {
          const token = sessionData.session.access_token;
          const nativeResult = window.AJSFNativeTracking.startTracking(token, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL);
          if (nativeResult !== "OK") $("ajsDutyStatus").textContent = nativeResult;
        }
        stopAjsfDutyWatch();
        ajsfDutyWatchId = navigator.geolocation.watchPosition(sendAjsfDutyLocation,
          error => $("ajsDutyStatus").textContent = "GPS उपलब्ध नहीं: " + error.message,
          {enableHighAccuracy:true, maximumAge:15000, timeout:20000});
      },
      async error => {
        await supabase.rpc("ajs_end_duty");
        ajsfDutySessionId = null;
        $("ajsDutyStatus").textContent = "GPS अनुमति/लोकेशन नहीं मिली; Duty शुरू नहीं हुई: " + error.message;
      },
      {enableHighAccuracy:true, maximumAge:0, timeout:20000}
    );
    $("ajsDutyStatus").textContent = "Duty शुरू हो रही है… GPS अनुमति दें और लोकेशन चालू रखें।";
    if (profile?.is_super_admin) loadAjsfSuperAdminTracking();
  } catch(error) {
    showMessage("Duty Start नहीं हुई: " + (error?.message || String(error)), "error");
  } finally { setBusy(btn,false); }
}

async function endAjsfDuty() {
  const btn = $("ajsDutyEndBtn");
  setBusy(btn,true,"Duty बंद हो रही है…");
  try {
    const {error} = await supabase.rpc("ajs_end_duty");
    if (error) throw error;
    window.AJSFNativeTracking?.stopTracking?.();
    stopAjsfDutyWatch();
    ajsfDutySessionId = null;
    await loadAjsfDutyState();
    $("ajsDutyStatus").textContent = "Duty End हो गई। अब लोकेशन रिकॉर्ड नहीं होगी।";
    if (profile?.is_super_admin) loadAjsfSuperAdminTracking();
  } catch(error) { showMessage("Duty End नहीं हुई: " + (error?.message || String(error)), "error"); }
  finally { setBusy(btn,false); }
}

async function loadAjsfDutyState() {
  const {data,error} = await supabase.from("staff_duty_sessions")
    .select("id,duty_started_at,duty_ended_at").eq("staff_id",currentUser.id)
    .order("duty_started_at",{ascending:false}).limit(1);
  if (error) throw error;
  const latest = data?.[0] || null;
  const inTime = $("ajsDutyInTime"), outTime = $("ajsDutyOutTime");
  if (inTime) inTime.textContent = latest?.duty_started_at ? new Date(latest.duty_started_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"medium"}) : "—";
  if (outTime) outTime.textContent = latest?.duty_ended_at ? new Date(latest.duty_ended_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"medium"}) : "—";
  if (latest && !latest.duty_ended_at) {
    ajsfDutySessionId = latest.id;
    $("ajsDutyStatus").textContent = "Duty चालू है · शुरू: " + new Date(latest.duty_started_at).toLocaleString("hi-IN");
    if (window.AJSFNativeTracking?.startTracking) {
      const {data: authData} = await supabase.auth.getSession();
      const token = authData?.session?.access_token;
      if (token) window.AJSFNativeTracking.startTracking(token, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL);
    }
    if (navigator.geolocation) ajsfDutyWatchId = navigator.geolocation.watchPosition(sendAjsfDutyLocation,
      error => $("ajsDutyStatus").textContent = "GPS उपलब्ध नहीं: " + error.message,
      {enableHighAccuracy:true,maximumAge:15000,timeout:20000});
  } else {
    ajsfDutySessionId = null;
    $("ajsDutyStatus").textContent = latest?.duty_ended_at
      ? "पिछली Duty समाप्त: " + new Date(latest.duty_ended_at).toLocaleString("hi-IN")
      : "अभी Duty बंद है।";
  }
}

async function loadAjsfSuperAdminTracking() {
  if (!profile?.is_super_admin) return;
  const host = $("ajsTrackingRows");
  if (!host) return;
  const {data,error} = await supabase.from("staff_location_history")
    .select("staff_id,latitude,longitude,accuracy_m,recorded_at,profiles!staff_location_history_staff_id_fkey(full_name,staff_code,role)")
    .gte("recorded_at",new Date(Date.now()-30*86400000).toISOString())
    .order("recorded_at",{ascending:false}).limit(3000);
  if (error) { host.textContent = "लोकेशन लोड नहीं हुई: " + error.message; return; }
  const latest = new Map();
  (data || []).forEach(row => { if (!latest.has(row.staff_id)) latest.set(row.staff_id,row); });
  const rows = [...latest.values()];
  const mapLink = row => "https://www.openstreetmap.org/?mlat=" + encodeURIComponent(row.latitude) + "&mlon=" + encodeURIComponent(row.longitude) + "#map=17/" + encodeURIComponent(row.latitude) + "/" + encodeURIComponent(row.longitude);
  host.innerHTML = rows.length ? "<table><thead><tr><th>कर्मचारी</th><th>Role</th><th>Last Active</th><th>Accuracy</th><th>Map</th></tr></thead><tbody>" +
    rows.map(row => {
      const p = row.profiles || {};
      return "<tr><td>" + esc(p.full_name || row.staff_id) + "<br><small>" + esc(p.staff_code || "") + "</small></td><td>" + esc(p.role || "") + "</td><td>" + esc(new Date(row.recorded_at).toLocaleString("hi-IN")) + "</td><td>" + esc(row.accuracy_m == null ? "—" : Math.round(row.accuracy_m) + " m") + "</td><td><a href=\"" + mapLink(row) + "\" target=\"_blank\" rel=\"noopener\">Map खोलें</a></td></tr>";
    }).join("") + "</tbody></table>" : "<p class='muted'>पिछले 30 दिनों में कोई लोकेशन रिकॉर्ड नहीं मिली।";
  const historyHost = $("ajsTrackingHistoryRows");
  if (historyHost) historyHost.innerHTML = (data || []).length ? "<table><thead><tr><th>कर्मचारी</th><th>समय</th><th>Latitude</th><th>Longitude</th><th>Map</th></tr></thead><tbody>" +
    (data || []).map(row => {
      const p = row.profiles || {};
      return "<tr><td>" + esc(p.full_name || row.staff_id) + "</td><td>" + esc(new Date(row.recorded_at).toLocaleString("hi-IN")) + "</td><td>" + esc(Number(row.latitude).toFixed(6)) + "</td><td>" + esc(Number(row.longitude).toFixed(6)) + "</td><td><a href=\"" + mapLink(row) + "\" target=\"_blank\" rel=\"noopener\">Map</a></td></tr>";
    }).join("") + "</tbody></table>" : "<p class='muted'>कोई history उपलब्ध नहीं है।";
  const dutyHost = $("ajsDutyHistoryRows");
  if (dutyHost) {
    const {data:sessions,error:sessionError} = await supabase.from("staff_duty_sessions")
      .select("staff_id,duty_started_at,duty_ended_at,profiles!staff_duty_sessions_staff_id_fkey(full_name,staff_code,role)")
      .gte("duty_started_at",new Date(Date.now()-30*86400000).toISOString())
      .order("duty_started_at",{ascending:false}).limit(1000);
    dutyHost.innerHTML = sessionError ? "<p class='muted'>Duty history लोड नहीं हुई: " + esc(sessionError.message) + "</p>" :
      (sessions || []).length ? "<table><thead><tr><th>कर्मचारी</th><th>Role</th><th>Duty Start</th><th>Duty End</th></tr></thead><tbody>" +
      sessions.map(s => { const p=s.profiles||{}; return "<tr><td>"+esc(p.full_name||s.staff_id)+"</td><td>"+esc(p.role||"")+"</td><td>"+esc(new Date(s.duty_started_at).toLocaleString("hi-IN"))+"</td><td>"+esc(s.duty_ended_at?new Date(s.duty_ended_at).toLocaleString("hi-IN"):"अभी Duty चालू")+"</td></tr>"; }).join("") +
      "</tbody></table>" : "<p class='muted'>कोई Duty history उपलब्ध नहीं है।";
  }
}

async function initAjsfTracking() {
  ensureTrackingPanel();
  $("ajsTrackingPanel")?.classList.remove("hidden");
  $("ajsSuperAdminTracking")?.classList.toggle("hidden", !profile?.is_super_admin);
  try { await loadAjsfDutyState(); } catch(error) { $("ajsDutyStatus").textContent = "Duty स्थिति लोड नहीं हुई: " + error.message; }
  if (profile?.is_super_admin) {
    await loadAjsfSuperAdminTracking();
    if (ajsfLocationRefreshTimer) clearInterval(ajsfLocationRefreshTimer);
    ajsfLocationRefreshTimer = setInterval(loadAjsfSuperAdminTracking,30000);
  }
}


async function loadProfile(user) {
  let { data, error } = await supabase.from("profiles")
    .select("full_name, role, staff_code, is_active, is_super_admin")
    .eq("id", user.id).single();
  // Safe rollout: old schema remains login-compatible until tracking migration is applied.
  if (error && /is_super_admin|column/i.test(error.message || "")) {
    ({ data, error } = await supabase.from("profiles")
      .select("full_name, role, staff_code, is_active")
      .eq("id", user.id).single());
  }
  if (error || !data || !data.is_active) throw new Error("सक्रिय प्रोफाइल नहीं मिली। Admin से संपर्क करें।");
  profile = data;
}

function renderShell() {
  $("loginCard").classList.add("hidden");
  $("dashboardCard").classList.remove("hidden");
  $("staffName").textContent = profile.full_name || "Staff";
  $("staffCode").textContent = profile.staff_code || "—";
  $("staffRole").textContent = canAdmin() ? "Admin" : "Collector";
  const roleNote = $("roleNote");
  if (roleNote) {
    roleNote.textContent = canAdmin()
      ? "आप सभी ग्राहक, लोन और भुगतान देख सकते हैं।"
      : "आपको केवल आपके assigned ग्राहक दिखेंगे।";
    roleNote.classList.toggle("hidden", isAjsfAndroidApp());
  }
  const adminOnly = $("adminOnly");
  const collectorOnly = $("collectorOnly");
  if (adminOnly) adminOnly.classList.toggle("hidden", !canAdmin());
  if (collectorOnly) collectorOnly.classList.toggle("hidden", canAdmin());
  const loanAdminTools = $("loanAdminTools");
  if (loanAdminTools) loanAdminTools.classList.toggle("hidden", !canAdmin());
  const loanCloseTools = $("loanCloseTools");
  if (loanCloseTools) loanCloseTools.classList.toggle("hidden", !canAdmin());
  const dashboard = $("dashboardCard");
  dashboard.classList.toggle("collector-mode", !canAdmin());
  dashboard.classList.remove("collector-payment-mode");
  // Android APK uses a clean corporate menu home; the website keeps its existing navigation.
  if (isAjsfAndroidApp()) initAjsfCorporateMenu();
  // Show the live KPI summary for Admin on web and Android; keep it hidden for Collectors.
  const summaryGrid = dashboard.querySelector(":scope > .grid");
  if (summaryGrid) {
    summaryGrid.classList.toggle("ajs-dashboard-kpis", isAjsfAndroidApp());
    summaryGrid.style.setProperty("display", canAdmin() ? "" : "none", "important");
  }
  activateTab(isAjsfAndroidApp() ? "ajs-menu-home" : (canAdmin() ? "customers" : "collector-demand"));
  const staffAdminSetupBtn = $("staffAdminSetupBtn");
  if (staffAdminSetupBtn) staffAdminSetupBtn.classList.toggle("hidden", !canAdmin());
  const staffPasswordResetBtn = $("staffPasswordResetBtn");
  if (staffPasswordResetBtn) staffPasswordResetBtn.classList.toggle("hidden", !canAdmin());
  const settlementAdminOnly = $("settlementAdminOnly");
  if (settlementAdminOnly) settlementAdminOnly.classList.toggle("hidden", !canAdmin());
  initAjsfTracking().catch(error => console.warn("AJSF tracking initialization failed", error));
}

function isAjsfAndroidApp() {
  // MainActivity exposes AJSFNativeDownload and AJSFNativeTracking; AJSFNativePrint is not registered.
  return typeof window.AJSFNativeDownload !== "undefined" || typeof window.AJSFNativeTracking !== "undefined";
}
function initAjsfCorporateMenu() {
  const dashboard = $("dashboardCard");
  const sidebar = dashboard?.querySelector(".sidebar");
  const content = dashboard?.querySelector(".dashboard-content");
  if (!dashboard || !sidebar || !content || $("ajsCorporateMenuHome")) return;
  sidebar.classList.add("ajs-legacy-nav-hidden");
  const menuItems = [
    {tab:"customers",title:"Customer Register",sub:"ग्राहक जोड़ें और खोजें",icon:"♙"},
    {tab:"customer-call",title:"Customer Call",sub:"ग्राहक को कॉल करें",icon:"☎"},
    {tab:"customer-verification",title:"Customer Verification",sub:"फोटो और पता सत्यापन",icon:"▣"},
    {tab:"loans",title:"नया / Repeat Loan",sub:"नया लोन दर्ज करें",icon:"＋"},
    {tab:"loan-close",title:"पुराना Loan बंद करें",sub:"पुराना लोन बंद करें",icon:"✓"},
    {tab:"loan-accounts",title:"Customer Accounts",sub:"ग्राहक के सभी खाते",icon:"▤"},
    {tab:"loan-register",title:"Loan-wise Register",sub:"हर लोन का अलग रिकॉर्ड",icon:"▥"},
    {tab:"ledger",title:"CUSTOMER DIGITAL KHATA",sub:"ग्राहक का पूरा लेन-देन",icon:"₹"},
    {tab:"schedule",title:"Repayment Schedule",sub:"किस्तों की तारीखें",icon:"▦"},
    {tab:"statement",title:"Loan Statement",sub:"लोन का पूरा विवरण",icon:"▧"},
    {tab:"collector-demand",title:"Today's Collection Demand",sub:"आज की वसूली मांग",icon:"◷"},
    {tab:"payment",title:"Payment Entry",sub:"नई जमा एंट्री",icon:"＋"},
    {tab:"payments",title:"Payment History",sub:"जमा रसीदों का रिकॉर्ड",icon:"↻"},
    {tab:"receipt-requests",title:"Receipt Cancellation",sub:"रसीद रद्द करने के अनुरोध",icon:"⊘"},
    {tab:"daily-settlement",title:"Daily Collection Settlement",sub:"Cash / UPI मिलान",icon:"⇄"},
    {tab:"reminder",title:"WhatsApp / SMS Reminder",sub:"ग्राहक को रिमाइंडर",icon:"✉"},
    {tab:"staff-password",title:"Staff & Password",sub:"कर्मचारी और सुरक्षा",icon:"⚙"}
  ];
  // Collector dashboard uses the same clean one-card-per-feature layout,
  // but excludes admin-only loan creation/closure, settlement approval and staff settings.
  const collectorMenuTabs = new Set([
    "customers","customer-call","customer-verification","loan-accounts","loan-register",
    "schedule","ledger","statement","collector-demand","payment","payments","reminder"
  ]);
  const available = menuItems.filter(item => {
    const source = sidebar.querySelector('[data-tab="'+item.tab+'"]');
    if (canAdmin()) {
      if (item.tab === "staff-password") return true;
      if (item.tab === "collector-demand") return false;
      return source && !source.classList.contains("hidden") && getComputedStyle(source).display !== "none";
    }
    if (!collectorMenuTabs.has(item.tab)) return false;
    if (item.tab === "collector-demand") return true;
    return !!source;
  });
  const home = document.createElement("section");
  home.id = "ajsCorporateMenuHome";
  home.className = "ajs-corp-menu";
  home.innerHTML = '<div class="ajs-corp-welcome"><span class="eyebrow">ARK JAN SAMRIDDHI FOUNDATION</span><h2>मुख्य मेन्यू</h2><p>हर सुविधा का अलग विकल्प चुनें</p></div><div class="ajs-corp-grid">'+
    available.map(item => '<button type="button" class="ajs-corp-card" data-corp-tab="'+item.tab+'"><span class="ajs-corp-icon">'+item.icon+'</span><span class="ajs-corp-card-copy"><strong>'+item.title+'</strong><small>'+item.sub+'</small></span><span class="ajs-corp-arrow">›</span></button>').join("")+
    '</div>';
  content.prepend(home);
  const style = document.createElement("style");
  style.id = "ajsCorporateMenuStyles";
  style.textContent = `
    .ajs-legacy-nav-hidden{display:none!important}
    .ajs-corp-menu{padding:8px 2px 22px}
    .ajs-corp-welcome{padding:8px 4px 14px}
    .ajs-corp-welcome h2{margin:6px 0 3px;font-size:1.35rem}
    .ajs-corp-welcome p{margin:0;color:var(--muted,#718078)}
    .ajs-corp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .ajs-corp-card{min-height:94px;border:1px solid var(--border,#dce5df);border-radius:14px;background:var(--card,#fff);color:var(--text,#173b30);padding:11px 9px;display:flex;align-items:center;gap:8px;text-align:left;box-shadow:0 4px 14px #173b3010;min-width:0}
    .ajs-corp-icon{width:36px;height:36px;flex:0 0 36px;border-radius:11px;background:#eaf3ee;color:#174b3a;display:grid;place-items:center;font-size:20px;font-weight:700}
    .ajs-corp-card-copy{min-width:0;flex:1}
    .ajs-corp-card strong{display:block;font-size:.8rem;line-height:1.25;overflow-wrap:anywhere}
    .ajs-corp-card small{display:block;color:var(--muted,#718078);font-size:.66rem;margin-top:4px;line-height:1.25}
    .ajs-corp-arrow{font-size:21px;color:#789087;flex:0 0 auto}
    .ajs-corp-card:active{transform:scale(.985);background:#f1f7f3}
    @media(max-width:420px){.ajs-corp-grid{gap:8px}.ajs-corp-card{padding:9px 7px;min-height:88px;gap:6px}.ajs-corp-icon{width:32px;height:32px;flex-basis:32px;font-size:18px}.ajs-corp-card strong{font-size:.74rem}.ajs-corp-card small{font-size:.62rem}}
  `;
  document.head.appendChild(style);
  home.addEventListener("click", event => {
    const card = event.target.closest("[data-corp-tab]");
    if (card) activateTab(card.dataset.corpTab);
  });
}
function activateTab(tab) {
  const androidMenu = isAjsfAndroidApp();
  if (androidMenu && tab === "ajs-menu-home") {
    $("ajsCorporateMenuHome")?.classList.remove("hidden");
    $("ajsCorporateSubMenu")?.classList.add("hidden");
    document.querySelectorAll("[data-panel]").forEach(p => p.classList.add("hidden"));
    $("backToDashboardBtn")?.classList.add("hidden");
    return;
  }
  document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll("[data-panel]").forEach(p => p.classList.toggle("hidden", p.dataset.panel !== tab));
  if (androidMenu) {
    $("ajsCorporateMenuHome")?.classList.add("hidden");
    $("ajsCorporateSubMenu")?.classList.add("hidden");
  }
  const backButton = $("backToDashboardBtn");
  const defaultTab = canAdmin() ? "customers" : "collector-demand";
  if (backButton) backButton.classList.toggle("hidden", androidMenu ? false : tab === defaultTab);
}
function goToDashboard() {
  $("dashboardCard")?.classList.remove("collector-payment-mode");
  $("receiptPanel")?.classList.add("hidden");
  activateTab(isAjsfAndroidApp() ? "ajs-menu-home" : (canAdmin() ? "customers" : "collector-demand"));
  window.scrollTo({top:0,behavior:"smooth"});
}
window.ajsfHandleAndroidBack = function() {
  const defaultTab = canAdmin() ? "customers" : "collector-demand";
  const activeTab = document.querySelector("[data-tab].active")?.dataset.tab || defaultTab;
  const receiptOpen = $("receiptPanel") && !$("receiptPanel").classList.contains("hidden");
  const anyPanelOpen = Array.from(document.querySelectorAll("[data-panel]")).some(panel => !panel.classList.contains("hidden"));
  const corporateSubmenuOpen = $("ajsCorporateSubMenu") && !$("ajsCorporateSubMenu").classList.contains("hidden");
  if ((isAjsfAndroidApp() && (anyPanelOpen || corporateSubmenuOpen)) || activeTab !== defaultTab || receiptOpen) {
    goToDashboard();
    return true;
  }
  return false;
};
document.addEventListener("click", e => {
  const tab = e.target.closest("[data-tab]");
  if (tab) activateTab(tab.dataset.tab);
});

async function openStaffPasswordPanel() {
  if (!canAdmin()) return;
  activateTab("staff-password");
  const select = $("staffPasswordTarget");
  if (!select) return showMessage("Password Management पैनल नहीं मिला।", "error");
  if (select.dataset.loaded === "1") return;
  const button = $("staffPasswordResetBtn");
  setBusy(button, true, "Staff सूची लोड हो रही है…");
  try {
    const { data, error } = await supabase.from("profiles")
      .select("id, full_name, staff_code, role")
      .eq("is_active", true).in("role", ["admin", "collector"]).order("full_name");
    if (error) throw error;
    select.innerHTML = '<option value="">अकाउंट चुनें</option>' + (data || []).map(p =>
      '<option value="' + esc(p.id) + '">' + esc(p.full_name) + ' · ' + esc(p.staff_code || "—") + ' · ' + (p.role === "admin" ? "Admin" : "Collector") + '</option>'
    ).join("");
    select.dataset.loaded = "1";
    if (!data?.length) showMessage("कोई सक्रिय Staff / Collector अकाउंट नहीं मिला।", "warn");
  } catch (err) {
    showMessage("Staff सूची लोड नहीं हुई: " + (err?.message || String(err)), "error");
  } finally {
    setBusy(button, false);
  }
}

document.addEventListener("click", event => {
  const button = event.target.closest("#staffPasswordResetBtn");
  if (!button) return;
  event.preventDefault();
  openStaffPasswordPanel();
});

async function fetchAllSupabaseRows(makeQuery, pageSize = 1000) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await makeQuery().range(from, from + pageSize - 1);
    if (error) return { data: null, error };
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return { data: rows, error: null };
}

async function loadAll() {
  showMessage("डेटा लोड हो रहा है…");
  const customerQuery = () => {
    let query = supabase.from("customers")
      .select("id, customer_code, full_name, center_name, contact_number, area, address, collection_day, assigned_collector, customer_status, recovery_status, status_reason, status_changed_at, status_notes, is_active")
      .order("full_name");
    if (!canAdmin()) query = query.eq("assigned_collector", currentUser.id);
    return query;
  };
  const loanQuery = () => supabase.from("loans")
    .select("id, loan_reference, customer_id, loan_type, disbursement_date, loan_amount, emi_amount, total_emis_required, status, source_total_collected, source_osp, source_emis_paid, source_emis_pending, previous_loan_id, is_archived")
    .eq("is_archived", false).order("created_at", {ascending:false});
  const weeklyQuery = () => supabase.from("loan_weekly_status")
    .select("loan_id, week_no, is_paid, source_marker");
  const advanceQuery = () => supabase.from("advance_ledger").select("*");
  let c, l, w, adv;
  try {
    [c, l, w, adv] = await Promise.all([
      fetchAllSupabaseRows(customerQuery),
      fetchAllSupabaseRows(loanQuery),
      fetchAllSupabaseRows(weeklyQuery),
      fetchAllSupabaseRows(advanceQuery)
    ]);
  } catch (networkError) {
    c = {error:networkError}; l = {error:networkError}; w = {error:networkError}; adv = {error:networkError};
  }
  if (c.error || l.error) {
    const cached = await readSnapshot(`user:${currentUser.id}`);
    if (!cached?.value) throw new Error("डेटा ऑनलाइन लोड नहीं हुआ और इस डिवाइस पर Offline Backup भी नहीं मिला।");
    customers = cached.value.customers || [];
    loans = cached.value.loans || [];
    payments = cached.value.payments || [];
    weeklyStatuses = cached.value.weeklyStatuses || [];
    advanceLedger = cached.value.advanceLedger || [];
    const pendingOffline = (await readPaymentQueue()).filter(item => item.collector_id === currentUser.id);
    payments.push(...pendingOffline.map(item => ({...item.payload, id:null, offline_pending:true})));
    renderData();
    await syncQueuedPayments();
    await refreshConnectionStatus();
    showMessage("Offline डेटा खुल गया। इंटरनेट आने पर Pending Payments अपने आप Sync होंगे।", "warn");
    return;
  }
  customers = c.data || [];
  loans = l.data || [];
  weeklyStatuses = w && !w.error ? (w.data || []) : [];
  advanceLedger = adv && !adv.error ? (adv.data || []) : [];
  payments = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("payments").select("*")
      .order("created_at", {ascending:false}).range(from, from + 999);
    if (error) { payments = []; break; }
    payments.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  try { await cacheSnapshot(`user:${currentUser.id}`, {customers, loans, payments, weeklyStatuses, advanceLedger}); }
  catch (cacheError) { console.warn("Offline cache unavailable", cacheError); }
  const requestResult = await supabase.from("receipt_cancellation_requests").select("*").order("created_at",{ascending:false});
  receiptCancellationRequests = requestResult.error ? [] : (requestResult.data || []);
  renderData();
  await applyMaturedAdvances();
  await syncQueuedPayments();
  await refreshConnectionStatus();
  showMessage("डेटा सफलतापूर्वक लोड हुआ। जमा राशि में आयातित पुरानी वसूली और नए भुगतान शामिल हैं; बकाया में नए भुगतान घटाए गए हैं।", "success");
}

function renderCollectorDemand() {
  const select = $("collectorDemandDay");
  const body = $("collectorDemandRows");
  const dateInput = $("collectorDemandDate");
  const groupSelect = $("collectorDemandGroup");
  if (!select || !body || canAdmin()) return;
  const weekdays = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  if (dateInput && !dateInput.value) dateInput.value = localDateValue();
  const demandDate = dateInput?.value || localDateValue();
  const selectedDate = new Date(demandDate + "T00:00:00");
  const day = select.value || weekdays[selectedDate.getDay()];
  const isMonthly = day === "MONTHLY";
  const group = groupSelect?.value || "";
  const collectedByLoan = {};
  payments.filter(p => !p.is_reversal).forEach(p => {
    const paidAt = p.paid_at || p.created_at;
    if (settlementDateKey(paidAt) === demandDate) {
      collectedByLoan[p.loan_id] = (collectedByLoan[p.loan_id] || 0) + Number(p.amount || p.payment_amount || 0);
    }
  });
  const advanceByLoan = {};
  advanceLedger.forEach(entry => {
    if (entry.entry_type !== "advance_adjusted" || entry.due_date !== demandDate) return;
    advanceByLoan[entry.loan_id] = (advanceByLoan[entry.loan_id] || 0) + Number(entry.amount || 0);
  });
  const customerById = new Map(customers.map(c => [c.id,c]));
  const totalsByLoan = paymentsByLoan();
  const rows = [];
  loans.forEach(loan => {
    const customer = customerById.get(loan.customer_id);
    if (!customer || customer.is_active === false || (customer.customer_status || "ACTIVE") !== "ACTIVE") return;
    if (group && String(customer.center_name || "") !== group) return;
    if ((isMonthly ? customer.collection_day !== "MONTHLY" : String(customer.collection_day || "").toLowerCase() !== day.toLowerCase()) || loan.status !== "active") return;
    const figures = loanFigures(loan, totalsByLoan);
    if (figures.outstanding <= 0) return;
    const emi = Number(loan.emi_amount || 0);
    const collectedToday = Number(collectedByLoan[loan.id] || 0);
    const advanceAdjustedToday = Number(advanceByLoan[loan.id] || 0);
    const remainingDemand = Math.max(0,Math.round((emi-collectedToday-advanceAdjustedToday)*100)/100);
    rows.push({customer,loan,emi,collectedToday,advanceAdjustedToday,remainingDemand});
  });
  rows.sort((a,b) =>
    String(a.customer.center_name || "").localeCompare(String(b.customer.center_name || "")) ||
    String(a.customer.full_name || "").localeCompare(String(b.customer.full_name || ""))
  );
  if (groupSelect) {
    const currentGroup = groupSelect.value;
    const groups = [...new Set(customers.map(c => String(c.center_name || "").trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b));
    groupSelect.innerHTML = '<option value="">सभी Group / Center</option>' + groups.map(name => '<option value="' + esc(name) + '">' + esc(name) + '</option>').join("");
    if (groups.includes(currentGroup)) groupSelect.value = currentGroup;
  }
  const customerCount = new Set(rows.map(row => row.customer.id)).size;
  const totalDemand = rows.reduce((sum,row) => sum + row.emi,0);
  const totalCollected = rows.reduce((sum,row) => sum + row.collectedToday,0);
  const totalRemaining = rows.reduce((sum,row) => sum + row.remainingDemand,0);
  $("collectorDemandCustomerCount").textContent = customerCount.toLocaleString("en-IN");
  $("collectorDemandTotal").textContent = money(totalDemand);
  $("collectorDemandCollection").textContent = money(totalCollected);
  $("collectorDemandLoanCount").textContent = rows.length.toLocaleString("en-IN");
  $("collectorDemandPeriod").textContent = (isMonthly ? "मासिक किस्त मांग" : day + " की किस्त मांग") + " · " + demandDate;
  $("collectorDemandRemaining").textContent = money(totalRemaining);
  body.innerHTML = rows.map(row => `<tr>
    <td>${esc(formatCustomerId(row.customer.customer_code))}</td>
    <td><strong>${esc(row.customer.full_name || "—")}</strong><small class="demand-subline">${esc(row.customer.contact_number || "")}</small></td>
    <td>${esc(row.customer.center_name || "—")}</td>
    <td>${esc(row.loan.loan_reference || "—")}</td>
    <td>${money(row.emi)}</td>
    <td>${money(row.collectedToday)}</td>
    <td><strong>${money(row.remainingDemand)}</strong></td>
    <td>${row.remainingDemand > 0 ? `<button type="button" class="demand-collect-btn" data-customer-id="${esc(row.customer.id)}" data-loan-id="${esc(row.loan.id)}" data-demand="${row.remainingDemand}">राशि जमा करें</button>` : '<span class="success-text">आज जमा</span>'}</td>
  </tr>`).join("") || `<tr><td colspan="8" class="empty">आज इस Collection Day के लिए कोई Active EMI मांग नहीं है।</td></tr>`;
}
function renderData() {
  $("customersCount").textContent = customers.length;
  $("loansCount").textContent = loans.length;
  $("paymentsCount").textContent = payments.length;
  const today = new Date().toISOString().slice(0,10);
  const todayPayments = payments.filter(p => !p.is_reversal && String(p.paid_at || p.created_at || "").slice(0,10) === today);
  $("todayTotal").textContent = money(todayPayments.reduce((s,p) => s + Number(p.amount || p.payment_amount || 0), 0));
  const totalsByLoan = paymentsByLoan();
  const figures = loans.map(l => loanFigures(l, totalsByLoan));
  $("collectedTotal").textContent = money(figures.reduce((s, f) => s + f.collected, 0));
  $("outstandingTotal").textContent = money(figures.reduce((s, f) => s + f.outstanding, 0));
  const operationalCustomers = customers.filter(c => c.is_active !== false && (c.customer_status || "ACTIVE") === "ACTIVE");
  renderCustomerCallResults();
  const customerRegisterRows = [...operationalCustomers].sort((a,b) =>
    String(a.center_name || "").localeCompare(String(b.center_name || "")) ||
    String(a.full_name || "").localeCompare(String(b.full_name || ""))
  );
  $("customerRows").innerHTML = customerRegisterRows.map((c,i) =>
    "<tr data-center=\"" + esc(c.center_name || "") + "\" data-day=\"" + esc(c.collection_day || "") + "\"><td data-label=\"SR. NO\">" + (i+1) + "</td><td data-label=\"CENTER NAME\">" + esc(c.center_name || "—") + "</td><td data-label=\"CUSTOMER NAME\"><strong>" + esc(c.full_name || "—") + "</strong></td><td data-label=\"CONTACT NUMBER\">" + esc(phone(c.contact_number) || "—") + "</td><td data-label=\"CUSTOMER ID\">" + esc(formatCustomerId(c.customer_code)) + "</td><td data-label=\"AREA\">" + esc(c.area || "—") + "</td><td data-label=\"ADDRESS\">" + esc(c.address || "—") + "</td><td data-label=\"COLLECTION DAY\">" + esc(c.collection_day || "—") + "</td><td data-label=\"STATUS\">" + esc(c.customer_status || "—") + "</td><td data-label=\"ACTION\">" + "" + (canAdmin() ? "<button type=\"button\" class=\"customer-edit secondary\" data-customer-id=\"" + esc(c.id) + "\">Edit</button> <button type=\"button\" class=\"customer-remove secondary\" data-customer-id=\"" + esc(c.id) + "\">हटाएँ</button>" : "") + "</td></tr>"
  ).join("") || "<tr><td colspan=\"10\" class=\"empty\">कोई ग्राहक नहीं मिला।</td></tr>"
  // Bind actions directly on each freshly-rendered button; avoid delegated capture handlers.
  $("customerRows").querySelectorAll(".customer-account-create").forEach(button => {
    button.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      createCustomerPortalAccount(button.dataset.customerId, button);
    };
  });
  $("customerRows").querySelectorAll(".customer-verify").forEach(button => {
    button.onclick = event => {
      event.preventDefault(); event.stopPropagation();
      openCustomerVerification(button.dataset.customerId);
    };
  });
  $("customerRows").querySelectorAll(".customer-edit").forEach(button => { button.onclick = event => { event.preventDefault(); event.stopPropagation(); openCustomerEdit(button.dataset.customerId); }; });
  $("customerRows").querySelectorAll(".customer-remove").forEach(button => {
    button.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      removeCustomerRecord(button.dataset.customerId, button);
    };
  });
  // Re-apply active search/group/day filters after each customer-list refresh.
  filterCustomerRows();
  refreshCustomerHouseFilter(operationalCustomers);
  const loanFilter = $("loanCustomerFilter");
  if (loanFilter) {
    const selectedLoanCustomer = loanFilter.value;
    loanFilter.innerHTML = '<option value="">सभी ग्राहक</option>' + operationalCustomers.map(c => `<option value="${esc(c.id)}">${esc(formatCustomerId(c.customer_code))} · ${esc(c.full_name || "")}</option>`).join("");
    if (customers.some(c => c.id === selectedLoanCustomer)) loanFilter.value = selectedLoanCustomer;
  }
  const loanCustomerId = loanFilter?.value || "";
  const accountRows = operationalCustomers.filter(c => !loanCustomerId || c.id === loanCustomerId).map(c => {
    const customerLoans = loans.filter(l => l.customer_id === c.id);
    const customerCollected = customerLoans.reduce((sum,l) => sum + loanFigures(l,totalsByLoan).collected,0);
    const customerOsp = customerLoans.reduce((sum,l) => sum + loanFigures(l,totalsByLoan).outstanding,0);
    return `<tr data-day="${esc(c.collection_day || "")}" data-house="${esc(c.center_name || "")}" data-search="${esc([c.customer_code,c.full_name,c.contact_number,c.area,c.address].join(" "))}"><td>${esc(formatCustomerId(c.customer_code))}</td><td><strong>${esc(c.full_name || "—")}</strong></td><td>${esc(phone(c.contact_number) || "—")}</td><td>${customerLoans.length}</td><td>${money(customerCollected)}</td><td><strong>${money(customerOsp)}</strong></td><td><button type="button" class="khata-open-btn" data-customer-id="${esc(c.id)}">खाता खोलें</button></td></tr>`;
  }).join("");
  $("loanCustomerAccounts").innerHTML = accountRows || `<tr><td colspan="7" class="empty">कोई ग्राहक खाता नहीं मिला।</td></tr>`;
  refreshAccountHouseFilter(operationalCustomers);
  filterCustomerAccounts();
  $("loanCustomerAccounts").querySelectorAll(".khata-open-btn").forEach(button => {
    button.addEventListener("click", () => {
      const customerId = button.dataset.customerId;
      $("ledgerCustomer").value = customerId;
      if ($("ledgerSearch")) $("ledgerSearch").value = "";
      activateTab("ledger");
      loadCustomerLedger();
    });
  });
  $("loanRows").innerHTML = loans.filter(l => !loanCustomerId || l.customer_id === loanCustomerId).map(l => {
    const c = customers.find(x => x.id === l.customer_id);
    const f = loanFigures(l, totalsByLoan);
    return `<tr><td>${esc(l.loan_reference)}</td><td>${esc(c?.full_name || l.customer_id)}</td><td>${esc(l.loan_type)}</td><td>${money(l.loan_amount)}</td><td>${money(l.emi_amount)}</td><td>${esc(l.total_emis_required)}</td><td>${money(f.collected)}</td><td>${money(f.outstanding)}</td><td>${esc(l.status)}</td></tr>`;
  }).join("") || `<tr><td colspan="9" class="empty">कोई लोन रिकॉर्ड नहीं मिला।</td></tr>`;
  const customerOptions = `<option value="">ग्राहक चुनें</option>` + operationalCustomers.map(c => `<option value="${esc(c.id)}">${esc(formatCustomerId(c.customer_code))} · ${esc(c.full_name)}</option>`).join("");
  if ($("verificationCustomer")) {
    const selectedVerificationCustomer = $("verificationCustomer").value;
    $("verificationCustomer").innerHTML = customerOptions;
    if (customers.some(c => c.id === selectedVerificationCustomer)) $("verificationCustomer").value = selectedVerificationCustomer;
  }
  const selectedNewLoanCustomer = $("newLoanCustomer")?.value || "";
  if ($("newLoanCustomer")) {
    const customerSelect = $("newLoanCustomer");
    const selectedCustomer = operationalCustomers.find(c => c.id === selectedNewLoanCustomer);
    customerSelect.innerHTML = customerSelect.dataset.customerLocked === "true" && selectedCustomer
      ? '<option value="' + esc(selectedCustomer.id) + '">' + esc(formatCustomerId(selectedCustomer.customer_code)) + ' · ' + esc(selectedCustomer.full_name || "") + '</option>'
      : customerOptions;
    if (selectedCustomer) customerSelect.value = selectedCustomer.id;
  }
  const selectedClosureLoan = $("closeLoanSelect")?.value || "";
  if ($("closeLoanSelect")) {
    $("closeLoanSelect").innerHTML = '<option value="">Active Loan चुनें</option>' + loans.filter(l=>l.status==="active").map(l=>{const c=customers.find(x=>x.id===l.customer_id);return '<option value="'+esc(l.id)+'">'+esc(l.loan_reference)+' · '+esc(c?.full_name||"")+'</option>';}).join("");
    if (loans.some(l => l.id === selectedClosureLoan && l.status === "active")) $("closeLoanSelect").value = selectedClosureLoan;
  }
  if ($("newLoanPrevious")) updateRepeatLoanOptions();
  if ($("closeLoanSelect")) updateClosurePaymentOptions();
  renderNewLoanCustomerDetails();

  $("reminderCustomer").innerHTML = customerOptions;
  updateReminderLoanOptions();
  refreshPaymentCustomerOptions();
  $("ledgerCustomer").innerHTML = customerOptions;
  filterLedgerCustomers();
  $("statementCustomer").innerHTML = customerOptions;
  filterScheduleCustomers();
  refreshLoanOptions();
  filterCustomerRows();
  filterStatementCustomers();
  $("paymentRows").innerHTML = payments.map(p => {
    const c = customers.find(x => x.id === p.customer_id);
    const l = loans.find(x => x.id === p.loan_id);
    return `<tr class="${p.is_reversal ? "muted" : ""}"><td>${esc((p.id || "").slice(0,8).toUpperCase())}</td><td>${esc(formatDate(p.paid_at))}</td><td>${esc(c?.full_name || p.customer_id)}</td><td>${esc(l?.loan_reference || "—")}</td><td>${money(p.amount)}</td><td>${esc(p.payment_mode || "—")}</td><td>${p.is_reversal ? (p.reverses_payment_id ? "Reversal Entry" : "रद्द") : `<button type="button" class="secondary receipt-cancel-request-btn" data-payment-id="${esc(p.id)}" ${p.offline_pending ? "disabled" : ""}>गलत रसीद की Request</button>`}</td></tr>`;
  }).join("") || `<tr><td colspan="7" class="empty">अभी भुगतान उपलब्ध नहीं हैं।</td></tr>`;
  renderCollectorDemand();
  renderAdvanceBalanceInfo();
  renderReceiptCancellationRequests();
}



function updateReminderLoanOptions() {
  const customerId = $("reminderCustomer")?.value || "";
  const eligible = loans.filter(l => l.customer_id === customerId && l.status === "active");
  $("reminderLoan").innerHTML = '<option value="">लोन चुनें</option>' + eligible.map(l => `<option value="${esc(l.id)}">${esc(l.loan_reference)} · ${money(l.loan_amount)}</option>`).join("");
  if (eligible.length === 1) $("reminderLoan").value = eligible[0].id;
  buildReminderMessage();
}
function buildReminderMessage() {
  const customer = customers.find(c => c.id === $("reminderCustomer")?.value);
  const loan = loans.find(l => l.id === $("reminderLoan")?.value);
  const info = $("reminderInfo");
  if (!customer) {
    $("reminderMessage").value = "";
    if (info) info.textContent = "पहले ग्राहक चुनें।";
    return;
  }
  const totals = paymentsByLoan();
  const f = loan ? loanFigures(loan, totals) : null;
  const emi = loan ? money(loan.emi_amount) : "";
  const osp = loan ? money(f.outstanding) : "";
  const message = `नमस्ते ${customer.full_name} जी,\n\nARK JAN SAMRIDDHI FOUNDATION (AJSF) की ओर से आपकी निर्धारित लोन किस्त के संबंध में विनम्र स्मरण।${loan ? `\nLoan Ref: ${loan.loan_reference}\nकिस्त राशि: ${emi}\nशेष बकाया: ${osp}` : ""}\n\nकृपया अपनी निर्धारित किस्त समय पर जमा करें। भुगतान के बाद रसीद अवश्य प्राप्त करें। किसी जानकारी के लिए अपने कलेक्टर से संपर्क करें।\n\nधन्यवाद,\nAJSF Team`;
  $("reminderMessage").value = message;
  if (info) info.textContent = `ग्राहक: ${customer.full_name} · मोबाइल: ${phone(customer.contact_number) || "नंबर उपलब्ध नहीं"}`;
}
function reminderPhone() {
  const customer = customers.find(c => c.id === $("reminderCustomer")?.value);
  let digits = String(phone(customer?.contact_number) || "").replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  return digits;
}
function openReminder(channel) {
  const customer = customers.find(c => c.id === $("reminderCustomer")?.value);
  if (!customer) return showMessage("पहले ग्राहक चुनें।", "warn");
  const digits = reminderPhone();
  if (!digits || digits.length < 10) return showMessage("इस ग्राहक का सही मोबाइल नंबर उपलब्ध नहीं है।", "warn");
  const message = $("reminderMessage").value.trim();
  if (!message) return showMessage("Reminder message खाली है।", "warn");
  const url = channel === "whatsapp"
    ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
    : `sms:+${digits}?body=${encodeURIComponent(message)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}
async function createCustomerPortalAccount(customerId, button) {
  if (!canAdmin()) return showMessage("Customer Login बनाने का अधिकार केवल Admin को है।", "warn");
  if (!navigator.onLine) return showMessage("Customer Login बनाने के लिए इंटरनेट आवश्यक है।", "warn");
  const customer = customers.find(c => c.id === customerId);
  if (!customer) return showMessage("ग्राहक रिकॉर्ड नहीं मिला। Refresh करें।", "error");
  if (!/^[0-9]{10}$/.test(String(customer.contact_number || "").replace(/[^0-9]/g, ""))) {
    return showMessage("पहले ग्राहक का सही 10 अंकों का मोबाइल नंबर Customer Register में अपडेट करें।", "warn");
  }
  if (!window.confirm(`${customer.full_name} (${formatCustomerId(customer.customer_code)}) के लिए Customer Portal Login बनाना है? Login ID उनका registered mobile number होगा।`)) return;
  setBusy(button, true, "Login बन रहा है…");
  try {
    const { data, error } = await supabase.functions.invoke("admin-create-customer-account", { body: { customer_id: customerId } });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "Customer Login नहीं बना।");
    showMessage(`Customer Login बन गया। Login ID: ${data.phone}. शुरुआती Password Admin द्वारा सुरक्षित तरीके से ग्राहक को दें।`, "success");
    button.textContent = "Login बन गया";
    button.disabled = true;
  } catch (error) {
    showMessage("Customer Login नहीं बन पाया: " + (error?.message || "Edge Function / Default Password configuration जाँचें।"), "error");
  } finally {
    setBusy(button, false);
  }
}

async function removeCustomerRecord(customerId, button) {
  if (!canAdmin()) return showMessage("ग्राहक हटाने का अधिकार केवल Admin को है।", "warn");
  if (!navigator.onLine) return showMessage("ग्राहक हटाने के लिए इंटरनेट कनेक्शन आवश्यक है।", "warn");
  const customer = customers.find(c => c.id === customerId); if (!customer) return showMessage("ग्राहक रिकॉर्ड नहीं मिला। Refresh करके दोबारा प्रयास करें।", "error");
  if (!window.confirm("क्या आप ग्राहक " + customer.full_name + " (" + formatCustomerId(customer.customer_code) + ") को हटाना चाहते हैं?\n\nLoan / Payment या अन्य linked records होने पर ग्राहक केवल INACTIVE होगा। केवल बिना हिसाब वाले Trial ग्राहक का Registration और Verification हटेगा।")) return;
  setBusy(button, true, "प्रक्रिया जारी…");
  try {
    const {data,error}=await supabase.rpc("admin_remove_customer",{p_customer_id:customerId}); if(error) throw error; const outcome=Array.isArray(data)?data[0]:data;
    if(outcome?.result==="deleted"){const paths=(outcome.verification_file_paths||[]).flatMap(row=>Object.values(row||{}).filter(Boolean));if(paths.length){const cleanup=await supabase.storage.from("customer-verification").remove(paths);if(cleanup.error)console.warn("Storage cleanup needed:",cleanup.error);}}
    await loadAll();
    if(outcome?.result==="deleted") showMessage("ग्राहक "+(outcome.customer_code||customer.customer_code)+" और उसका Verification हट गया। Audit Log सुरक्षित है।","success");
    else if(outcome?.result==="deactivated") showMessage("इस ग्राहक के Loan / Payment या अन्य linked records मौजूद हैं। इसलिए इसे INACTIVE किया गया है; पुराना हिसाब सुरक्षित है।","success");
    else showMessage("परिणाम स्पष्ट नहीं मिला। Refresh करके जाँचें।","warn");
  } catch(error){showMessage("ग्राहक हटाने की प्रक्रिया पूरी नहीं हुई: "+(error?.message||String(error)),"error");} finally{setBusy(button,false);}
}

function openCustomerEdit(customerId){
  if(!canAdmin()) return showMessage("ग्राहक Update करने का अधिकार केवल Admin को है।","warn"); const customer=customers.find(c=>c.id===customerId); if(!customer) return showMessage("ग्राहक रिकॉर्ड नहीं मिला।","error");
  const form=$("customerForm"); form.dataset.editCustomerId=customerId; ["customer_code","full_name","center_name","contact_number","area","address","collection_day","assigned_collector"].forEach(key=>{const field=form.elements.namedItem(key);if(field)field.value=customer[key]||"";});
  $("customerFormTitle").textContent="ग्राहक विवरण Update करें"; $("customerFormSubmit").textContent="ग्राहक Update करें"; $("cancelCustomerEdit").classList.remove("hidden"); form.classList.remove("hidden"); form.scrollIntoView({behavior:"smooth",block:"start"});
}
function resetCustomerEditForm(){const form=$("customerForm");delete form.dataset.editCustomerId;form.reset();$("customerFormTitle").textContent="नया ग्राहक जोड़ें";$("customerFormSubmit").textContent="ग्राहक सेव करें";$("cancelCustomerEdit").classList.add("hidden");}
async function loadCustomerLedger() {
  const customerId = $("ledgerCustomer").value;
  const summary = $("ledgerSummary"), rows = $("ledgerRows");
  if (!customerId) {
    summary.textContent = "ग्राहक खोजकर चुनें।";
    rows.innerHTML = `<tr><td colspan="6" class="empty">कोई ग्राहक चयनित नहीं है।</td></tr>`;
    return;
  }
  const customer = customers.find(c => c.id === customerId);
  const customerLoans = loans.filter(l => l.customer_id === customerId);
  summary.textContent = "Ledger लोड हो रहा है…";
  const { data, error } = await supabase.from("payments")
    .select("id, client_tx_id, loan_id, amount, paid_at, payment_mode, remarks")
    .eq("customer_id", customerId).eq("is_reversal", false)
    .order("paid_at", {ascending:false});
  if (error) {
    summary.textContent = "Ledger लोड नहीं हुआ: " + error.message;
    rows.innerHTML = `<tr><td colspan="6" class="empty">डेटा उपलब्ध नहीं है।</td></tr>`;
    return;
  }
  const paymentRows = data || [];
  const paid = paymentRows.reduce((s,p) => s + Number(p.amount || 0), 0);
  const importedCollected = customerLoans.reduce((s,l) => s + Number(l.source_total_collected || 0), 0);
  const totalCollected = importedCollected + paid;
  const paymentTotalsByLoan = paymentRows.reduce((totals,p) => {
    if (p.loan_id) totals[p.loan_id] = (totals[p.loan_id] || 0) + Number(p.amount || 0);
    return totals;
  }, {});
  const totalLoanAmount = customerLoans.reduce((sum,l) => sum + Number(l.loan_amount || 0), 0);
  const totalOutstanding = customerLoans.reduce((sum,l) => sum + loanFigures(l,paymentTotalsByLoan).outstanding, 0);
  const loanBalanceRows = customerLoans.map(l => {
    const figures = loanFigures(l,paymentTotalsByLoan);
    return `<tr><td>${esc(l.loan_reference || "—")}</td><td>${money(l.loan_amount)}</td><td>${money(figures.collected)}</td><td><strong>${money(figures.outstanding)}</strong></td></tr>`;
  }).join("") || `<tr><td colspan="4">इस ग्राहक का कोई Loan record उपलब्ध नहीं है।</td></tr>`;
  const khataEvents = [];
  customerLoans.forEach(l => {
    const loanPayments = paymentRows.filter(p => p.loan_id === l.id).map(p => ({
      date: new Date(p.paid_at || p.created_at || 0), loan:l, kind:"payment",
      amount:Number(p.amount || 0), detail:"Payment Received · " + (p.payment_mode || "Cash").toUpperCase().replace("_"," "),
      receipt:(p.id || p.client_tx_id || "").slice(0,8).toUpperCase()
    }));
    if (l.source_osp != null) {
      khataEvents.push({date:null,loan:l,kind:"opening",amount:Number(l.source_osp||0),detail:"Imported Opening Outstanding"});
    } else {
      khataEvents.push({date:new Date(l.disbursement_date || l.created_at || 0),loan:l,kind:"disbursement",amount:Number(l.loan_amount||0),detail:"Loan Disbursed"});
      if(Number(l.source_total_collected||0)>0) khataEvents.push({date:null,loan:l,kind:"imported-payment",amount:Number(l.source_total_collected||0),detail:"Previous Collection (Imported)"});
    }
    khataEvents.push(...loanPayments);
  });
  const runningByLoan = Object.fromEntries(customerLoans.map(l => [l.id,0]));
  const eventRank = {opening:0,disbursement:1,"imported-payment":2,payment:3};
  const eventOrder = khataEvents.sort((a,b) =>
    (eventRank[a.kind] ?? 4)-(eventRank[b.kind] ?? 4) ||
    (a.date?.getTime()||0)-(b.date?.getTime()||0)
  );
  const khataRows = eventOrder.map(event => {
    if(event.kind==="opening") runningByLoan[event.loan.id] = event.amount;
    else if(event.kind==="disbursement") runningByLoan[event.loan.id] += event.amount;
    else runningByLoan[event.loan.id] = Math.max(0,runningByLoan[event.loan.id]-event.amount);
    const runningTotal = Object.values(runningByLoan).reduce((sum,n)=>sum+n,0);
    const dateLabel = event.date && !Number.isNaN(event.date.getTime()) ? formatDate(event.date.toISOString()) : "Imported / Opening";
    return `<tr><td>${esc(dateLabel)}</td><td>${esc(event.detail)}${event.receipt ? " · "+esc(event.receipt) : ""}</td><td>${esc(event.loan.loan_reference||"—")}</td><td>${event.kind==="disbursement"?money(event.amount):"—"}</td><td>${["payment","imported-payment"].includes(event.kind)?money(event.amount):"—"}</td><td><strong>${money(runningTotal)}</strong></td></tr>`;
  }).join("") || `<tr><td colspan="6" class="empty">इस ग्राहक का कोई Loan या Payment रिकॉर्ड उपलब्ध नहीं है।</td></tr>`;
  summary.innerHTML = `<div id="ledgerPrintArea">
    <div class="ledger-print-brand"><img src="./assets/ajsf-logo.png" alt="AJSF Logo" width="72" height="72" style="width:72px;height:72px;max-width:72px;max-height:72px;object-fit:contain;flex:0 0 72px"><div><h2>ARK JAN SAMRIDDHI FOUNDATION</h2><p>SAPNE AAPKE SATH HAMARA</p><strong>CUSTOMER DIGITAL KHATA / ग्राहक खाता</strong></div></div>
    <div class="ledger-print-customer"><span><small>Customer ID</small><b>${esc(formatCustomerId(customer?.customer_code))}</b></span><span><small>Customer Name</small><b>${esc(customer?.full_name || "—")}</b></span><span><small>Center</small><b>${esc(customer?.center_name || "—")}</b></span><span><small>Mobile</small><b>${esc(phone(customer?.contact_number) || "—")}</b></span></div>
    <div class="ledger-print-totals"><span><small>Total Loan Amount</small><b>${money(totalLoanAmount)}</b></span><span><small>All-time Collection</small><b>${money(totalCollected)}</b></span><span><small>Outstanding Balance / कुल बकाया</small><b>${money(totalOutstanding)}</b></span><span><small>Recorded Transactions</small><b>${paymentRows.length.toLocaleString("en-IN")}</b></span></div>
    <h3>Loan-wise Outstanding Balance / लोन अनुसार बाकी राशि</h3>
    <div class="tablewrap ledger-tablewrap"><table id="ledgerLoanBalanceTable"><thead><tr><th>Loan Ref</th><th>Loan Amount</th><th>Total Collected</th><th>Remaining Balance</th></tr></thead><tbody>${loanBalanceRows}</tbody></table></div>
    <h3>Khata Transaction History / लेन-देन और चलता बकाया</h3>
    <p class="small muted">हर Loan का हिसाब अलग रखा गया है। पुराने Excel का aggregate balance “Imported / Opening” के रूप में दिखता है; उसकी कोई अनुमानित तारीख या नकली receipt नहीं बनाई गई है। नीचे Loan Disbursement, दर्ज Payment और हर लेन-देन के बाद कुल बाकी दिखता है।</p>
    <div class="tablewrap ledger-tablewrap"><table id="ledgerPaymentTable"><thead><tr><th>तारीख</th><th>विवरण</th><th>Loan Ref</th><th>Loan दिया</th><th>Payment जमा</th><th>बाकी बकाया</th></tr></thead><tbody>${khataRows}</tbody></table></div>
    <p class="ledger-generated">Statement Generated: ${new Date().toLocaleString("en-IN")}</p>
  </div>`;
  rows.innerHTML = khataRows;
}

const WEEKDAY_INDEX = {Sunday:0,Monday:1,Tuesday:2,Wednesday:3,Thursday:4,Friday:5,Saturday:6};
function localISODate(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function displayDueDate(d) {
  return d.toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"});
}
function filterScheduleCustomers() {
  const select = $("scheduleCustomer");
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">ग्राहक चुनें</option>' + customers.map(c => `<option value="${esc(c.id)}">${esc(formatCustomerId(c.customer_code))} · ${esc(c.full_name || "")} · ${esc(phone(c.contact_number))}</option>`).join("");
  if (customers.some(c => c.id === current)) select.value = current;
  renderCustomerPickerResults("scheduleCustomer","scheduleSearch","scheduleCustomerResults");
}function populateScheduleLoans() {
  const id = $("scheduleCustomer").value;
  const list = loans.filter(l => l.customer_id === id);
  $("scheduleLoan").innerHTML = `<option value="">लोन चुनें</option>` + list.map(l => `<option value="${esc(l.id)}">${esc(l.loan_reference || "Loan")} · ${money(l.loan_amount)}</option>`).join("");
  $("scheduleOutput").innerHTML = "लोन चुनें।";
}
function renderRepaymentSchedule() {
  const loanId = $("scheduleLoan").value;
  const loan = loans.find(l => l.id === loanId);
  const output = $("scheduleOutput");
  if (!loan) { output.innerHTML = "ग्राहक और लोन चुनने पर Schedule दिखाई देगा।"; return; }
  const customer = customers.find(c => c.id === loan.customer_id);
  const weekday = customer?.collection_day;
  const targetDay = WEEKDAY_INDEX[weekday];
  if (!loan.disbursement_date || targetDay === undefined) {
    output.innerHTML = `<p>इस ग्राहक के लिए सही Collection Day या Disbursement Date उपलब्ध नहीं है। Customer Register में Monday से Sunday में से दिन चुनें और Loan Disbursement Date जाँचें।</p>`;
    return;
  }
  const [yy,mm,dd] = String(loan.disbursement_date).slice(0,10).split("-").map(Number);
  const disb = new Date(yy,mm-1,dd);
  const first = new Date(disb);
  let delta = (targetDay - disb.getDay() + 7) % 7;
  if (delta === 0) delta = 7; // same-day disbursement: first installment is next week's selected day
  first.setDate(first.getDate()+delta);
  const count = Math.max(1,Math.min(60,Number(loan.total_emis_required || 24)));
  const emi = Number(loan.emi_amount || 0);
  const actualPayments = payments.filter(p => p.loan_id === loan.id && !p.is_reversal)
    .slice().sort((a,b) => new Date(a.paid_at)-new Date(b.paid_at));
  const datedPayments = actualPayments.map(p => ({date:new Date(p.paid_at),amount:Number(p.amount||0)}))
    .filter(p => !Number.isNaN(p.date.getTime())).sort((a,b)=>a.date-b.date);
  const today = new Date(); today.setHours(23,59,59,999);
  const rows = [];
  for(let i=0;i<count;i++){
    const due = new Date(first); due.setDate(first.getDate()+i*7); due.setHours(23,59,59,999);
    const cumulativePaid = datedPayments.filter(p=>p.date<=due).reduce((s,p)=>s+p.amount,0);
    const installmentTarget = emi*(i+1);
    const previousTarget = emi*i;
    let status = "Pending";
    if (cumulativePaid >= installmentTarget && emi > 0) status = "Paid";
    else if (cumulativePaid > previousTarget) status = "Partial";
    else if (due < today) status = "Overdue";
    rows.push(`<tr><td>${i+1}</td><td>${displayDueDate(due)}</td><td>${money(emi)}</td><td><span class="schedule-status ${status.toLowerCase()}">${status}</span></td><td class="passbook-paid-date"></td><td class="passbook-sign"></td></tr>`);
  }
  output.innerHTML = `<div id="repaymentSchedulePrint" class="repayment-fold-sheet">
    <section class="repayment-left">
      <h2>WEEKLY REPAYMENT SCHEDULE</h2>
      <table class="repayment-table">
        <colgroup><col style="width:9%"><col style="width:17%"><col style="width:25%"><col style="width:49%"></colgroup>
        <thead><tr><th>Week</th><th>Day</th><th>Due Date</th><th>Collector Signature</th></tr></thead>
        <tbody>${rows.map((row,i)=>{const due=new Date(first);due.setDate(first.getDate()+i*7);return `<tr><td>${i+1}</td><td>${esc(weekday)}</td><td>${displayDueDate(due)}</td><td class="repayment-sign-cell"></td></tr>`;}).join("")}</tbody>
      </table>
    </section>
    <aside class="repayment-right">
      <header class="repayment-brand"><img src="./assets/ajsf-logo.png" alt="AJSF Logo"><div><h1>ARK JAN SAMRIDDHI FOUNDATION</h1><p>SAPNE AAPKE SATH HAMARA</p></div></header>
      <h2 class="repayment-customer-title">CUSTOMER DETAILS / ग्राहक विवरण</h2>
      <div class="repayment-customer">
        <div><small>Customer Name / ग्राहक का नाम</small><b>${esc(customer?.full_name || "—")}</b></div>
        <div><small>Customer ID / ग्राहक आईडी</small><b>${esc(formatCustomerId(customer?.customer_code))}</b></div>
        <div><small>Mobile Number / मोबाइल</small><b>${esc(phone(customer?.contact_number) || "—")}</b></div>
        <div><small>Center Name / केंद्र</small><b>${esc(customer?.center_name || "—")}</b></div>
        <div><small>Loan Reference / लोन नंबर</small><b>${esc(loan.loan_reference || "—")}</b></div>
        <div><small>Disbursement Date / लोन वितरण तारीख</small><b>${formatDate(loan.disbursement_date)}</b></div>
        <div><small>Loan Amount / ऋण राशि</small><b>${money(loan.loan_amount)}</b></div>
        <div><small>Weekly EMI / साप्ताहिक किस्त</small><b>${money(emi)}</b></div>
        <div><small>Collection Day / वसूली दिन</small><b>${esc(weekday)}</b></div>
        <div><small>Total Installments / कुल किस्तें</small><b>${count} Weeks</b></div>
      </div>
      <div class="repayment-right-footer"><small>Customer Signature / ग्राहक हस्ताक्षर</small><span></span><small>Authorized Collector / अधिकृत कलेक्टर</small><span></span></div>
    </aside>
    <div class="repayment-fold-mark">FOLD</div>
  </div>`;

}
function printRepaymentSchedule() {
  if (!$("scheduleLoan").value) return showMessage("पहले ग्राहक और लोन चुनें।","warn");
  const area = $("repaymentSchedulePrint");
  if (!area) return showMessage("पहले Schedule लोड होने दें।","warn");
  openAjsfPrint("AJSF Repayment Schedule", area.outerHTML, `
    @page{size:A4 landscape;margin:5mm}
    body{padding:0;font-family:Arial,sans-serif;color:#20352d}
    .repayment-fold-sheet{position:relative;display:grid;grid-template-columns:1fr 1fr;width:100%;height:200mm;box-sizing:border-box;border:1px solid #244b3c;background:#fff}
    .repayment-left{grid-column:1;grid-row:1;padding:3mm 5mm 3mm 3mm;box-sizing:border-box;min-width:0}
    .repayment-right{grid-column:2;grid-row:1;padding:7mm 5mm 4mm 8mm;box-sizing:border-box;min-width:0;border-left:1px dashed #71877b}
    .repayment-left h2{font-size:11pt;color:#174b3c;text-align:center;margin:0 0 3mm;padding-bottom:2mm;border-bottom:1px solid #174b3c}
    .repayment-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8pt}
    .repayment-table th{background:#e8f1ec;color:#174b3c;font-weight:bold}
    .repayment-table th,.repayment-table td{border:.25mm solid #b9c9bf;padding:1.45mm 1.2mm;height:6.5mm;text-align:center;vertical-align:middle}
    .repayment-table td.repayment-sign-cell{height:6.5mm}
    .repayment-brand{display:flex;align-items:center;gap:4mm;padding-bottom:4mm;border-bottom:2px solid #174b3c}
    .repayment-brand img{width:25mm;height:25mm;object-fit:contain;flex:0 0 25mm}
    .repayment-brand h1{font-size:15pt;line-height:1.15;color:#174b3c;margin:0}
    .repayment-brand p{font-size:8pt;font-weight:bold;letter-spacing:.6px;color:#60756b;margin:2mm 0 0}
    .repayment-customer-title{font-size:10pt;color:#174b3c;margin:7mm 0 3mm}
    .repayment-customer{display:grid;grid-template-columns:1fr 1fr;gap:4mm 5mm}
    .repayment-customer div{min-height:12mm;padding:1mm 0;border-bottom:.25mm solid #d4dfd8}
    .repayment-customer small{display:block;font-size:7pt;color:#65776e;margin-bottom:1.5mm}
    .repayment-customer b{font-size:9pt;overflow-wrap:anywhere}
    .repayment-right-footer{margin-top:12mm;display:grid;grid-template-columns:1fr 1fr;gap:2mm 6mm;font-size:7pt;color:#52665c}
    .repayment-right-footer span{height:12mm;border-bottom:.25mm solid #52665c}
    .repayment-fold-mark{position:absolute;left:50%;top:0;bottom:0;border-left:.25mm dashed #82958b;font-size:0}
  `);;
}

function filterLedgerCustomers() {
  const select = $("ledgerCustomer");
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">ग्राहक चुनें</option>' + customers.map(c => `<option value="${esc(c.id)}">${esc(formatCustomerId(c.customer_code))} · ${esc(c.full_name || "")} · ${esc(phone(c.contact_number))}</option>`).join("");
  if (customers.some(c => c.id === current)) select.value = current;
  renderCustomerPickerResults("ledgerCustomer","ledgerSearch","ledgerCustomerResults");
}function printCustomerLedger() {
  if (!$("ledgerCustomer").value) return showMessage("पहले ग्राहक खोजकर चुनें।", "warn");
  const area = $("ledgerPrintArea");
  if (!area) return showMessage("पहले Ledger लोड होने दें।", "warn");
  openAjsfPrint("AJSF Customer Payment Ledger", area.innerHTML, `
    @page{size:A4 landscape;margin:9mm}
    body{font-size:9pt}
    .ledger-print-brand{display:flex;align-items:center;justify-content:center;gap:12px;border-bottom:2px solid #123f35;padding-bottom:8px;text-align:left}
    .ledger-print-brand img{display:block!important;width:18mm!important;height:18mm!important;max-width:18mm!important;max-height:18mm!important;min-width:18mm!important;min-height:18mm!important;flex:0 0 18mm!important;object-fit:contain!important}
    .ledger-print-brand h2{font-size:15pt;margin:0;color:#123f35}.ledger-print-brand p{font-size:8pt;margin:2px 0 5px}.ledger-print-brand strong{font-size:10pt}
    .ledger-print-customer{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:9px 0}
    .ledger-print-totals{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:9px;background:#edf5f0}
    .ledger-print-customer small,.ledger-print-totals small{display:block;font-size:8pt;margin-bottom:2px}
    .ledger-print-customer b,.ledger-print-totals b{font-size:9pt}
    h3{font-size:10pt;margin:10px 0 4px;color:#123f35}
    table{width:100%;border-collapse:collapse;font-size:8pt;margin:5px 0 9px}
    th,td{border:1px solid #cbd8d0;padding:5px;text-align:left}th{background:#edf5f0}
    .ledger-generated{text-align:right;font-size:8pt;margin-top:8px}
  `);
}

function renderCustomerCallResults() {
  const root = $("customerCallResults");
  if (!root) return;
  const groupSelect = $("customerCallGroup");
  const daySelect = $("customerCallDay");
  const dateInput = $("customerCallDate");
  const searchInput = $("customerCallSearch");
  const count = $("customerCallCount");
  const selectedGroup = groupSelect?.value || "";
  const normalize = value => String(value || "").toLocaleLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").trim();
  const active = customers.filter(c => c.is_active !== false && (c.customer_status || "ACTIVE") === "ACTIVE");

  if (groupSelect) {
    const groups = [...new Set(active.map(c => String(c.center_name || "").trim()).filter(Boolean))]
      .sort((a,b) => a.localeCompare(b, "hi"));
    groupSelect.innerHTML = '<option value="">सभी Group / Center</option>' +
      groups.map(group => '<option value="' + esc(group) + '">' + esc(group) + '</option>').join("");
    groupSelect.value = groups.includes(selectedGroup) ? selectedGroup : "";
  }

  const selectedDate = dateInput?.value || "";
  const isScheduledOnDate = customer => {
    if (!selectedDate) return true;
    return loans.some(loan => {
      if (loan.customer_id !== customer.id || loan.status !== "active" || loan.is_archived) return false;
      const total = Math.max(1, Number(loan.total_emis_required || 24));
      for (let installment = 1; installment <= total; installment++) {
        const due = advanceDueDate(loan, customer, installment);
        if (!due) continue;
        const dueKey = due.getFullYear() + "-" + String(due.getMonth() + 1).padStart(2, "0") + "-" + String(due.getDate()).padStart(2, "0");
        if (dueKey === selectedDate) return true;
      }
      return false;
    });
  };

  const q = (searchInput?.value || "").trim();
  const qNormalized = normalize(q);
  const digits = q.replace(/\D/g, "");
  const matches = active.filter(c => {
    if (groupSelect?.value && String(c.center_name || "").trim() !== groupSelect.value) return false;
    if (daySelect?.value && normalize(c.collection_day) !== normalize(daySelect.value)) return false;
    if (!isScheduledOnDate(c)) return false;
    if (!qNormalized) return true;
    const textMatch = [c.customer_code,c.full_name,c.center_name].some(v => normalize(v).includes(qNormalized));
    const phoneDigits = phone(c.contact_number).replace(/\D/g, "");
    return textMatch || (digits.length > 0 && phoneDigits.includes(digits));
  }).sort((a,b) =>
    String(a.center_name || "").localeCompare(String(b.center_name || ""), "hi") ||
    String(a.full_name || "").localeCompare(String(b.full_name || ""), "hi")
  );

  if (count) count.textContent = "कुल " + active.length + " सक्रिय ग्राहक · इस Filter में " + matches.length + " ग्राहक";
  root.innerHTML = matches.map(c => {
    const number = phone(c.contact_number);
    const dial = String(number || "").replace(/[^\d+]/g, "");
    return '<article class="customer-call-row"><div class="customer-call-info"><strong>' + esc(c.full_name || "—") + '</strong><small>' + esc(formatCustomerId(c.customer_code)) + ' · ' + esc(number || "मोबाइल उपलब्ध नहीं") + ' · ' + esc(c.center_name || "") + ' · ' + esc(c.collection_day || "दिन तय नहीं") + '</small></div>' + (dial ? '<a class="customer-call-action" href="tel:' + esc(dial) + '" aria-label="' + esc(c.full_name) + ' को कॉल करें">Call</a>' : '<span class="muted">नंबर नहीं है</span>') + '</article>';
  }).join("") || '<p class="customer-picker-empty">इस Filter में कोई सक्रिय ग्राहक नहीं मिला। Group, Collection Day, Date या Search बदलकर देखें।</p>';
}
function refreshAccountHouseFilter(sourceCustomers) {
  const houseFilter = $("accountHouseFilter");
  if (!houseFilter) return;
  const selectedHouse = houseFilter.value;
  const selectedDay = $("accountDayFilter")?.value || "";
  const source = sourceCustomers || customers.filter(c => c.is_active !== false && (c.customer_status || "ACTIVE") === "ACTIVE");
  const dayCustomers = source.filter(c => !selectedDay || String(c.collection_day || "").trim().toLocaleLowerCase() === selectedDay.trim().toLocaleLowerCase());
  const houses = [...new Set(dayCustomers.map(c => String(c.center_name || "").trim()).filter(Boolean))].sort((x,y) => x.localeCompare(y));
  houseFilter.innerHTML = '<option value="">सभी House / Center</option>' + houses.map(name => '<option value="' + esc(name) + '">' + esc(name) + '</option>').join("");
  if (houses.includes(selectedHouse)) houseFilter.value = selectedHouse;
}
function filterCustomerAccounts() {
  const norm = value => String(value || "").normalize("NFKC").replace(/\\s+/g, " ").trim().toLocaleLowerCase();
  const day = norm($("accountDayFilter")?.value);
  const house = norm($("accountHouseFilter")?.value);
  const query = norm($("accountSearch")?.value);
  const tbody = $("loanCustomerAccounts");
  if (!tbody) return;
  const rows = [...tbody.querySelectorAll("tr[data-day]")];
  let visible = 0;
  rows.forEach(row => {
    const match = (!day || norm(row.dataset.day) === day) && (!house || norm(row.dataset.house) === house) && (!query || norm(row.dataset.search + " " + row.textContent).includes(query));
    row.hidden = !match;
    row.style.display = match ? "" : "none";
    if (match) visible++;
  });
  tbody.querySelector("#accountFilterEmpty")?.remove();
  if (rows.length && !visible && (day || house || query)) {
    const empty = document.createElement("tr");
    empty.id = "accountFilterEmpty";
    empty.innerHTML = '<td colspan="7" class="empty">इस Collection Day / House में कोई ग्राहक नहीं मिला।</td>';
    tbody.appendChild(empty);
  }
}
function refreshCustomerHouseFilter(sourceCustomers) {
  const centerFilter = $("customerCenterFilter");
  if (!centerFilter) return;
  const selectedCenter = centerFilter.value;
  const selectedDay = $("customerDayFilter")?.value || "";
  const source = sourceCustomers || customers.filter(c => c.is_active !== false && (c.customer_status || "ACTIVE") === "ACTIVE");
  const dayCustomers = source.filter(c => !selectedDay || String(c.collection_day || "").trim().toLocaleLowerCase() === selectedDay.trim().toLocaleLowerCase());
  const houses = [...new Set(dayCustomers.map(c => String(c.center_name || "").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  centerFilter.innerHTML = '<option value="">सभी House / Center</option>' + houses.map(name => '<option value="' + esc(name) + '">' + esc(name) + '</option>').join("");
  if (houses.includes(selectedCenter)) centerFilter.value = selectedCenter;
}
function filterCustomerRows() {
  const normalize = value => String(value || "").normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase();
  const q = normalize($("customerFilter")?.value);
  const center = normalize($("customerCenterFilter")?.value);
  const day = normalize($("customerDayFilter")?.value);
  const tbody = $("customerRows");
  if (!tbody) return;
  const rows = [...tbody.querySelectorAll("tr")].filter(row => !row.classList.contains("empty"));
  let visibleCount = 0;
  rows.forEach(row => {
    const matchesText = !q || normalize(row.textContent).includes(q);
    const matchesCenter = !center || normalize(row.dataset.center) === center;
    const matchesDay = !day || normalize(row.dataset.day) === day;
    const visible = matchesText && matchesCenter && matchesDay;
    row.hidden = !visible;
    row.style.display = visible ? "" : "none";
    if (visible) visibleCount++;
  });
  tbody.querySelector("#customerFilterEmpty")?.remove();
  if (rows.length && visibleCount === 0 && (q || center || day)) {
    const empty = document.createElement("tr");
    empty.id = "customerFilterEmpty";
    empty.innerHTML = '<td colspan="10" class="empty">इस Group / Day में कोई ग्राहक नहीं मिला।</td>';
    tbody.appendChild(empty);
  }
}
function filterStatementCustomers() {
  const select = $("statementCustomer");
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">ग्राहक चुनें</option>' + customers.map(c => `<option value="${esc(c.id)}">${esc(formatCustomerId(c.customer_code))} · ${esc(c.full_name || "")} · ${esc(phone(c.contact_number))}</option>`).join("");
  if (customers.some(c => c.id === current)) select.value = current;
  renderCustomerPickerResults("statementCustomer","statementSearch","statementCustomerResults");
}function renderCustomerStatement() {
  const id = $("statementCustomer").value;
  const root = $("statementOutput");
  if (!id) { root.innerHTML = `<p class="muted">ग्राहक चुनने पर Loan Statement दिखाई देगा।</p>`; return; }
  const customer = customers.find(c => c.id === id);
  const customerLoans = loans.filter(l => l.customer_id === id);
  const customerPayments = payments.filter(p => p.customer_id === id && !p.is_reversal)
    .slice().sort((x,y) => new Date(x.paid_at) - new Date(y.paid_at));
  const totals = paymentsByLoan();
  const totalLoan = customerLoans.reduce((s,l) => s + Number(l.loan_amount || 0), 0);
  const totalCollected = customerLoans.reduce((s,l) => s + loanFigures(l, totals).collected, 0);
  const totalOutstanding = customerLoans.reduce((s,l) => s + loanFigures(l, totals).outstanding, 0);
  const loanRows = customerLoans.map(l => {
    const f = loanFigures(l, totals);
    return `<tr><td>${esc(l.loan_reference)}</td><td>${formatDate(l.disbursement_date)}</td><td>${money(l.loan_amount)}</td><td>${money(l.emi_amount)}</td><td>${esc(l.total_emis_required)}</td><td>${money(f.collected)}</td><td>${money(f.outstanding)}</td><td>${esc(l.status)}</td></tr>`;
  }).join("") || `<tr><td colspan="8">कोई Loan record उपलब्ध नहीं है।</td></tr>`;
  const paymentRows = customerPayments.map(p => {
    const loan = customerLoans.find(l => l.id === p.loan_id);
    return `<tr><td>${formatDate(p.paid_at)}</td><td>${esc((p.id || p.client_tx_id || "").slice(0,8).toUpperCase())}</td><td>${esc(loan?.loan_reference || "—")}</td><td>${esc((p.payment_mode || "—").toUpperCase().replace("_"," "))}</td><td>${money(p.amount)}</td><td>${esc(p.remarks || "—")}</td></tr>`;
  }).join("") || `<tr><td colspan="6">इस सिस्टम में कोई नया Payment record नहीं है।</td></tr>`;
  root.innerHTML = `<div id="statementPrintArea">
    <div class="statement-brand"><img src="./assets/ajsf-logo.png" alt="AJSF Logo" width="72" height="72" style="width:72px;height:72px;max-width:72px;max-height:72px;object-fit:contain;flex:0 0 72px"><div><h1>ARK JAN SAMRIDDHI FOUNDATION</h1><p>SAPNE AAPKE SATH HAMARA</p></div></div>
    <h2 class="statement-title">CUSTOMER LOAN STATEMENT / ग्राहक ऋण विवरण</h2>
    <div class="statement-customer"><div><small>Customer ID</small><b>${esc(formatCustomerId(customer?.customer_code))}</b></div><div><small>Customer Name</small><b>${esc(customer?.full_name)}</b></div><div><small>Center</small><b>${esc(customer?.center_name || "—")}</b></div><div><small>Mobile</small><b>${esc(phone(customer?.contact_number) || "—")}</b></div><div><small>Collection Day</small><b>${esc(customer?.collection_day || "—")}</b></div></div>
    <div class="statement-totals"><div><small>Total Loan Amount</small><b>${money(totalLoan)}</b></div><div><small>Total Collected</small><b>${money(totalCollected)}</b></div><div><small>Outstanding (OSP)</small><b>${money(totalOutstanding)}</b></div></div>
    <h3>Loan Details</h3><div class="tablewrap"><table><thead><tr><th>Loan Ref</th><th>Disbursement</th><th>Loan Amount</th><th>Weekly EMI</th><th>Terms</th><th>Total Collected</th><th>Outstanding</th><th>Status</th></tr></thead><tbody>${loanRows}</tbody></table></div>
    <h3>Payment History</h3><div class="tablewrap"><table><thead><tr><th>Payment Date</th><th>Receipt No.</th><th>Loan Ref</th><th>Mode</th><th>Amount</th><th>Remarks</th></tr></thead><tbody>${paymentRows}</tbody></table></div>
    <p class="statement-generated">Statement Generated: ${new Date().toLocaleString("en-IN")}</p>
    <p class="statement-note">Note: Total Collected includes imported historical collection total plus actual payment transactions recorded in AJSF ONLINE. Historical W1–W24 markers are not treated as individual dated payment receipts.</p>
  </div>`;
}
function printCustomerStatement() {
  if (!$("statementCustomer").value) return showMessage("पहले ग्राहक चुनें।", "warn");
  renderCustomerStatement();
  const area = $("statementPrintArea");
  if (!area) return showMessage("Statement तैयार नहीं हुआ।","warn");
  openAjsfPrint("AJSF Customer Loan Statement", area.outerHTML, `
    @page{size:A4 landscape;margin:8mm}
    body{font-size:8pt}
    .statement-brand{display:flex;align-items:center;justify-content:center;gap:10px;border-bottom:2px solid #123f35;padding-bottom:7px}
    .statement-brand img{width:17mm!important;height:17mm!important;max-width:17mm!important;max-height:17mm!important;flex:0 0 17mm!important}
    .statement-brand h1{font-size:14pt;margin:0}.statement-brand p{font-size:8pt;margin:2px 0}
    .statement-title{text-align:center;font-size:12pt;margin:8px 0}
    .statement-customer{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px;padding:7px 0}
    .statement-totals{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:8px;background:#edf5f0}
    .statement-customer small,.statement-totals small{display:block;font-size:7pt;margin-bottom:2px}
    .statement-customer b,.statement-totals b{font-size:8pt}
    h3{font-size:9pt;margin:9px 0 4px}
    table{width:100%;border-collapse:collapse;font-size:7.5pt;margin:4px 0 8px}
    th,td{border:1px solid #cbd8d0;padding:4px;text-align:left;white-space:normal}
    .statement-generated{text-align:right;font-size:7pt;margin-top:8px}
    .statement-note{font-size:6.5pt;margin-top:6px}
  `);
}

async function submitNewLoan(event) {
  event.preventDefault();
  if (!canAdmin()) return showMessage("नया Loan बनाने का अधिकार केवल Admin को है।","warn");
  const form=event.currentTarget, btn=form.querySelector('[type="submit"]'), d=Object.fromEntries(new FormData(form));
  const customer=customers.find(c=>c.id===d.customer_id && c.is_active!==false && (c.customer_status||"ACTIVE")==="ACTIVE");
  const previous=d.previous_loan_id ? loans.find(l=>l.id===d.previous_loan_id) : null;
  const amount=Number(d.loan_amount), emi=Number(d.emi_amount), terms=Number(d.total_emis_required);
  const ref=d.loan_reference.trim();
  if(!customer) return showMessage("सक्रिय ग्राहक चुनें।","warn");
  if(previous && (previous.customer_id!==customer.id || previous.status!=="closed")) return showMessage("Repeat Loan के लिए उसी ग्राहक का CLOSED पुराना Loan चुनें।","warn");
  if(!ref || !d.loan_type.trim() || !d.disbursement_date || !(amount>0) || !(emi>0) || !Number.isInteger(terms) || terms<1) return showMessage("सभी Loan विवरण सही भरें।","warn");
  if(loans.some(l=>String(l.loan_reference||"").trim().toLowerCase()===ref.toLowerCase())) return showMessage("यह Loan Ref पहले से मौजूद है। नया Ref डालें।","warn");
  setBusy(btn,true,"Loan सेव हो रहा है…");
  try {
    const {error}=await supabase.from("loans").insert({
      loan_reference:ref, customer_id:customer.id, loan_type:d.loan_type.trim(),
      disbursement_date:d.disbursement_date, loan_amount:amount, emi_amount:emi,
      total_emis_required:terms, status:"active", created_by:currentUser.id,
      is_archived:false, previous_loan_id:previous?.id||null
    });
    if(error) throw error;
    form.reset(); await loadAll();
    showMessage("नया Loan सफलतापूर्वक सेव हुआ। पुराना Loan अलग history में सुरक्षित है।","success");
  } catch(err) { showMessage("नया Loan सेव नहीं हुआ: "+(err?.message||String(err)),"error"); }
  finally { setBusy(btn,false); }
}
function renderNewLoanCustomerDetails() {
  const select = $("newLoanCustomer");
  const customerId = select?.value || "";
  const customer = customers.find(c => c.id === customerId);
  const target = $("newLoanCustomerDetails");
  const changeButton = $("changeNewLoanCustomerBtn");
  if (changeButton) changeButton.hidden = !customer || select?.dataset.customerLocked !== "true";
  if (!target) return;
  if (!customer) {
    target.innerHTML = '<span class="muted">ग्राहक चुनने पर विवरण दिखेगा।</span>';
    return;
  }
  target.innerHTML = '<strong>' + esc(customer.full_name || "—") + '</strong>' +
    '<div class="small muted">Customer ID: ' + esc(formatCustomerId(customer.customer_code)) +
    ' · मोबाइल: ' + esc(phone(customer.contact_number) || "—") +
    ' · Center: ' + esc(customer.center_name || "—") +
    ' · Collection Day: ' + esc(customer.collection_day || "—") + '</div>';
}
function lockNewLoanCustomerSelection() {
  const select = $("newLoanCustomer");
  if (!select?.value) return;
  const customer = customers.find(c => c.id === select.value);
  if (!customer) return;
  select.dataset.customerLocked = "true";
  select.innerHTML = '<option value="' + esc(customer.id) + '">' + esc(formatCustomerId(customer.customer_code)) + ' · ' + esc(customer.full_name || "") + '</option>';
  select.value = customer.id;
  renderNewLoanCustomerDetails();
}
function unlockNewLoanCustomerSelection() {
  const select = $("newLoanCustomer");
  if (!select) return;
  const selectedId = select.value;
  select.dataset.customerLocked = "false";
  select.innerHTML = '<option value="">ग्राहक चुनें</option>' + operationalCustomers.map(c =>
    '<option value="' + esc(c.id) + '">' + esc(formatCustomerId(c.customer_code)) + ' · ' + esc(c.full_name || "") + '</option>'
  ).join("");
  if (operationalCustomers.some(c => c.id === selectedId)) select.value = selectedId;
  select.focus();
  renderNewLoanCustomerDetails();
}
function updateRepeatLoanOptions() {
  const customerId = $("newLoanCustomer")?.value || "";
  const previousSelect = $("newLoanPrevious");
  const selectedPrevious = previousSelect?.value || "";
  const closed = loans.filter(l => l.customer_id === customerId && l.status === "closed");
  if (previousSelect) {
    previousSelect.innerHTML = '<option value="">नया Loan / कोई पिछला Loan नहीं</option>' +
      closed.map(l => '<option value="' + esc(l.id) + '">' + esc(l.loan_reference) + ' · बंद</option>').join("");
    if (closed.some(l => l.id === selectedPrevious)) previousSelect.value = selectedPrevious;
  }
  renderNewLoanCustomerDetails();
}
function handlePreviousLoanSelection() {
  const previousId = $("newLoanPrevious")?.value || "";
  if (!previousId) return renderNewLoanCustomerDetails();
  const previous = loans.find(l => l.id === previousId && l.status === "closed");
  if (!previous) return;
  const customer = customers.find(c => c.id === previous.customer_id && c.is_active !== false && (c.customer_status || "ACTIVE") === "ACTIVE");
  if (!customer) return showMessage("इस पुराने Loan का ग्राहक सक्रिय नहीं है। पहले ग्राहक की स्थिति जाँचें।", "warn");
  $("newLoanCustomer").value = customer.id;
  lockNewLoanCustomerSelection();
  updateRepeatLoanOptions();
  $("newLoanPrevious").value = previous.id;
}
function updateClosurePaymentOptions() {
  const loanId=$("closeLoanSelect")?.value;
  const rows=payments.filter(p=>p.loan_id===loanId && p.id && !p.is_reversal && !p.offline_pending);
  if($("closeFinalPayment")) $("closeFinalPayment").innerHTML='<option value="">अंतिम रसीद चुनें</option>'+rows.map(p=>'<option value="'+esc(p.id)+'">'+esc((p.id||"").slice(0,8).toUpperCase())+' · '+money(p.amount)+' · '+esc(formatDate(p.paid_at))+'</option>').join("");
}
async function submitLoanClosure(event) {
  event.preventDefault();
  if(!canAdmin()) return showMessage("Loan बंद करने का अधिकार केवल Admin को है।","warn");
  const form=event.currentTarget, btn=form.querySelector('[type="submit"]'), d=Object.fromEntries(new FormData(form));
  const loan=loans.find(l=>l.id===d.loan_id && l.status==="active");
  const payment=payments.find(p=>p.id===d.final_payment_id && p.loan_id===d.loan_id && !p.is_reversal && !p.offline_pending);
  if(!loan || !payment) return showMessage("सही Active Loan और उसी की सेव हुई अंतिम रसीद चुनें।","warn");
  const figures=loanFigures(loan,paymentsByLoan());
  const beforeFinal=Math.max(0,figures.outstanding+Number(payment.amount||0));
  if(figures.outstanding>0.01) return showMessage("Loan अभी बंद नहीं हो सकता। वर्तमान बकाया "+money(figures.outstanding)+" है। पहले पूरा भुगतान दर्ज करें।","warn");
  if(Number(payment.amount||0)<=0 || beforeFinal<=0.01) return showMessage("अंतिम रसीद की राशि जाँचें।","warn");
  setBusy(btn,true,"Loan बंद हो रहा है…");
  try {
    const {data,error}=await supabase.rpc("close_loan_after_final_payment",{
      p_loan_id:loan.id,p_final_payment_id:payment.id,
      p_closure_date:d.closure_date||localDateValue(),p_reason:d.reason||null
    });
    if(error) throw error;
    await loadAll();
    showMessage("Loan बंद हो गया। Final payment से पहले बकाया "+money(data?.outstanding_before_final)+" था। अब इसी ग्राहक का Repeat Loan अलग से बनाया जा सकता है।","success");
  } catch(err) { showMessage("Loan बंद नहीं हुआ: "+(err?.message||String(err)),"error"); }
  finally { setBusy(btn,false); }
}

let verificationPhotoFile = null;
let verificationSignatureFile = null;
const maskedIdentityDocs = {aadhaarFront:null,aadhaarBack:null,panFront:null};
const identityDocEditors = {};
let verificationHomePhoto1 = null, verificationHomePhoto2 = null;
async function compressVerificationImage(file) {
  if (!file) return null;
  if (!file.type.startsWith("image/")) throw new Error("कृपया JPG, PNG या WebP इमेज चुनें।");
  // Keep already-small images unchanged; compress high-resolution phone photos before upload.
  const maxBytes = 2 * 1024 * 1024;
  if (file.size <= maxBytes) return file;
  let bitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch (_) { throw new Error("यह फोटो पढ़ी नहीं जा सकी। कृपया JPG या PNG में दोबारा चुनें।"); }
  try {
    const maxSide = 1800;
    let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    let blob = null;
    for (let pass = 0; pass < 8; pass++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("फोटो कम्प्रेस करने के लिए पर्याप्त मेमोरी उपलब्ध नहीं है।");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const quality = [0.84, 0.80, 0.76, 0.72, 0.68, 0.64, 0.60, 0.56][pass];
      blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= maxBytes) break;
      scale *= 0.88;
    }
    if (!blob || blob.size > maxBytes) throw new Error("फोटो का आकार कम नहीं हो पाया। कृपया थोड़ी छोटी फोटो चुनें।");
    const baseName = (file.name || "verification-photo").replace(/\.[^.]+$/, "");
    return new File([blob], baseName + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
  } finally { bitmap.close?.(); }
}

let verificationCameraStream = null, verificationCameraTarget = null;
let verificationLocation = null;
let lastVerificationId = null;
let existingCustomerVerification = null;

function stopVerificationCamera() {
  if (verificationCameraStream) verificationCameraStream.getTracks().forEach(track=>track.stop());
  verificationCameraStream=null;
  const video=$("verificationCameraVideo"); if(video) video.srcObject=null;
  $("verificationCameraModal")?.classList.add("hidden");
}
async function openVerificationCamera(target) {
  verificationCameraTarget=target;
  const modal=$("verificationCameraModal"),video=$("verificationCameraVideo"),error=$("verificationCameraError");
  modal?.classList.remove("hidden"); if(error) error.textContent="कैमरा अनुमति की प्रतीक्षा…";
  try {
    if(!navigator.mediaDevices?.getUserMedia) throw new Error("इस browser में live camera उपलब्ध नहीं है। Gallery विकल्प इस्तेमाल करें।");
    verificationCameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    video.srcObject=verificationCameraStream; await video.play(); if(error) error.textContent="";
  } catch(err) { if(error) error.textContent=(err?.message||"कैमरा नहीं खुला।") + " कृपया Camera permission दें या Gallery चुनें।"; }
}
function setVerificationPhotoFor(target,file) {
  if(!file) return;
  if(!file.type.startsWith("image/")) return showMessage("कृपया फोटो फ़ाइल चुनें।","warn");
  const map={customer:["verificationPhotoPreview","verificationPhotoStatus"],home1:["verificationHome1Preview","verificationHome1Status"],home2:["verificationHome2Preview","verificationHome2Status"]};
  if(target==="customer") verificationPhotoFile=file;
  if(target==="home1") verificationHomePhoto1=file;
  if(target==="home2") verificationHomePhoto2=file;
  const [previewId,statusId]=map[target],preview=$(previewId);
  if(preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
  preview.dataset.objectUrl=URL.createObjectURL(file); preview.src=preview.dataset.objectUrl; preview.classList.remove("hidden");
  $(statusId).textContent="फोटो तैयार: "+file.name;
}
function captureVerificationCameraPhoto() {
  const video=$("verificationCameraVideo");
  if(!video?.videoWidth) return $("verificationCameraError").textContent="कैमरा तैयार नहीं है।";
  const canvas=document.createElement("canvas"); canvas.width=video.videoWidth; canvas.height=video.videoHeight;
  canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
  canvas.toBlob(blob=>{
    if(!blob) return showMessage("कैमरा फोटो तैयार नहीं हुई।","error");
    const file=new File([blob],"AJSF-"+verificationCameraTarget+"-"+Date.now()+".jpg",{type:"image/jpeg"});
    setVerificationPhotoFor(verificationCameraTarget,file); stopVerificationCamera();
  },"image/jpeg",0.88);
}

function setupIdentityDocEditor(key) {
  const input=$("doc-"+key), canvas=$("canvas-"+key), status=$("status-"+key), confirm=$("confirm-"+key);
  const rotateBtn=document.querySelector('[data-rotate-doc="'+key+'"]');
  if(!input||!canvas||!status||!confirm) return;
  const ctx=canvas.getContext("2d");
  let image=null, start=null, rect=null, masked=false, rotation=0;
  const redraw=()=>{
    if(!image)return;
    const swap=rotation%180!==0;
    canvas.width=swap?image.naturalHeight:image.naturalWidth;
    canvas.height=swap?image.naturalWidth:image.naturalHeight;
    ctx.save();
    if(rotation===90){ctx.translate(canvas.width,0);ctx.rotate(Math.PI/2);}
    else if(rotation===180){ctx.translate(canvas.width,canvas.height);ctx.rotate(Math.PI);}
    else if(rotation===270){ctx.translate(0,canvas.height);ctx.rotate(-Math.PI/2);}
    ctx.drawImage(image,0,0);
    ctx.restore();
    if(rect){ctx.fillStyle="#000";ctx.fillRect(rect.x,rect.y,rect.w,rect.h);}
  };
  const resetMask=()=>{
    rect=null;masked=false;maskedIdentityDocs[key]=null;
    confirm.checked=false;confirm.disabled=true;
  };
  input.addEventListener("change",()=>{
    const file=input.files?.[0];if(!file)return;
    if(!file.type.startsWith("image/")||file.size>8*1024*1024){status.textContent="कृपया 8 MB से छोटी image चुनें।";input.value="";return;}
    const url=URL.createObjectURL(file);image=new Image();
    image.onload=()=>{rotation=0;resetMask();redraw();status.textContent="फोटो सही दिशा में करें। फिर नंबर वाले हिस्से पर ड्रैग करके काला बॉक्स बनाएं।";URL.revokeObjectURL(url);};
    image.onerror=()=>{status.textContent="यह image पढ़ी नहीं जा सकी।";URL.revokeObjectURL(url);};image.src=url;
  });
  rotateBtn?.addEventListener("click",()=>{
    if(!image){status.textContent="पहले पहचान-पत्र की फोटो चुनें।";return;}
    rotation=(rotation+90)%360;resetMask();redraw();
    status.textContent="फोटो 90° घुमा दी गई। अब नंबर वाले हिस्से पर नया मास्क लगाएं।";
  });
  const point=e=>{const r=canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))};};
  canvas.addEventListener("pointerdown",e=>{
    if(!image)return;
    e.preventDefault();canvas.setPointerCapture(e.pointerId);start=point(e);rect={x:start.x,y:start.y,w:0,h:0};redraw();
  });
  canvas.addEventListener("pointermove",e=>{
    if(!start)return;const p=point(e);rect={x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y)};redraw();
  });
  const finish=()=>{
    if(!start)return;start=null;
    if(!rect||rect.w<canvas.width*.015||rect.h<canvas.height*.008){rect=null;redraw();status.textContent="मास्क थोड़ा बड़ा बनाएं और पूरा नंबर ढकें।";return;}
    redraw();masked=true;confirm.disabled=false;confirm.checked=false;
    status.textContent="काला मास्क दिख रहा है। अब नीचे पुष्टि वाले बॉक्स पर टिक करें।";
  };
  canvas.addEventListener("pointerup",finish);
  canvas.addEventListener("pointercancel",finish);
  confirm.addEventListener("change",()=>{
    if(!confirm.checked||!masked)return;
    canvas.toBlob(blob=>{
      if(!blob){confirm.checked=false;status.textContent="Masked image तैयार नहीं हुई।";return;}
      maskedIdentityDocs[key]=new File([blob],"AJSF-"+key+"-masked.png",{type:"image/png"});
      status.textContent="Masked copy तैयार और पुष्टि की गई। केवल यही सेव होगी।";
    },"image/png");
  });
}

function resetCustomerVerificationForm() {
  verificationPhotoFile=null; verificationSignatureFile=null; verificationHomePhoto1=null; verificationHomePhoto2=null;
  Object.keys(maskedIdentityDocs).forEach(k=>{maskedIdentityDocs[k]=null;if($("doc-"+k))$("doc-"+k).value="";if($("confirm-"+k))$("confirm-"+k).checked=false;if($("canvas-"+k)){const c=$("canvas-"+k);c.getContext("2d").clearRect(0,0,c.width,c.height);c.width=0;c.height=0;}if($("status-"+k))$("status-"+k).textContent="फोटो चुनें और नंबर पर काला मास्क लगाएं।";});
  verificationLocation=null; lastVerificationId=null; existingCustomerVerification=null;
  if($("verificationHistory")){$("verificationHistory").innerHTML="";$("verificationHistory").classList.add("hidden");}
  ["verificationGallery","verificationHome1Gallery","verificationHome2Gallery"].forEach(id=>{if($(id)) $(id).value="";});
  [["verificationPhotoPreview","verificationPhotoStatus","ग्राहक की स्पष्ट फोटो अनिवार्य है।"],["verificationHome1Preview","verificationHome1Status","घर का सामने वाला हिस्सा"],["verificationHome2Preview","verificationHome2Status","घर का दूसरा स्पष्ट एंगल"]].forEach(([p,s,msg])=>{if($(p)){$(p).src="";$(p).classList.add("hidden");}if($(s))$(s).textContent=msg;});
  if($("verificationLocationStatus")) $("verificationLocationStatus").textContent="अभी GPS Location नहीं ली गई है।";
  if($("verificationMessage")) $("verificationMessage").textContent="";
  if($("openVerificationPdf")) $("openVerificationPdf").disabled=true;
  if($("saveCustomerVerification")) $("saveCustomerVerification").textContent="Verification सेव करें और PDF बनाएं";
  if($("verificationNotes")) $("verificationNotes").value="";
  ["familyMotherName","familyMaritalStatus","familySpouseName","familyMaidenVillage","familyMaidenPost","familyMaidenTehsil","familyMaidenDistrict","familyMaidenState","familyBrothers","familySisters","familyFatherInLaw","familyMotherInLaw","familyBrothersInLaw","familySistersInLaw","familySons","familyDaughters","familyChildrenNames","familyOtherMembers","familyOtherNotes"].forEach(id=>{if($(id))$(id).value="";});
  if($("verificationSignaturePreview")){$("verificationSignaturePreview").src="";$("verificationSignaturePreview").classList.add("hidden");}
  if($("verificationSignatureStatus"))$("verificationSignatureStatus").textContent="ग्राहक के हस्ताक्षर की फोटो अपलोड करें (वैकल्पिक)।";
  if($("verificationSignatureGallery"))$("verificationSignatureGallery").value="";
}
async function loadCustomerVerification(customerId) {
  resetCustomerVerificationForm();
  if(!customerId) return;
  const msg=$("verificationMessage");
  if(msg) msg.textContent="पुराना Verification रिकॉर्ड खोजा जा रहा है…";
  try {
    const {data:history,error}=await supabase.from("customer_verifications").select("*").eq("customer_id",customerId).order("verified_at",{ascending:false});
    if(error) throw error;
    const records=history||[];
    const historyBox=$("verificationHistory");
    if(historyBox) { historyBox.innerHTML=records.length ? '<span class="small muted">केवल नवीनतम Verification दिखाया जा रहा है। नया Verification सेव करने पर पुराना रिकॉर्ड Replace होगा।</span>' : ""; historyBox.classList.toggle("hidden",!records.length); }
    const data=records[0];
    if(!data) { if(msg) msg.textContent="इस ग्राहक का Verification अभी नहीं हुआ है। नया Verification किया जा सकता है।"; return; }
    existingCustomerVerification=data; lastVerificationId=data.id;
    const signatureUrl=data.customer_signature_path?await (async()=>{const r=await supabase.storage.from("customer-verification").createSignedUrl(data.customer_signature_path,300);if(r.error)throw r.error;return r.data.signedUrl;})():"";
    if(signatureUrl&&$("verificationSignaturePreview")){$("verificationSignaturePreview").src=signatureUrl;$("verificationSignaturePreview").classList.remove("hidden");if($("verificationSignatureStatus"))$("verificationSignatureStatus").textContent="ग्राहक के हस्ताक्षर पहले से सेव हैं। नया अपलोड करने पर बदलेंगे।";}
    const signed=async path=>{if(!path)return "";const r=await supabase.storage.from("customer-verification").createSignedUrl(path,300);if(r.error)throw r.error;return r.data.signedUrl;};
    const [photo,home1,home2,af,ab,pan]=await Promise.all([signed(data.photo_path),signed(data.home_photo1_path),signed(data.home_photo2_path),signed(data.aadhaar_front_masked_path),signed(data.aadhaar_back_masked_path),signed(data.pan_front_masked_path)]);
    [["verificationPhotoPreview","verificationPhotoStatus",photo,"ग्राहक की पुरानी फोटो सेव है।"],["verificationHome1Preview","verificationHome1Status",home1,"घर की फोटो 1 सेव है।"],["verificationHome2Preview","verificationHome2Status",home2,"घर की फोटो 2 सेव है।"]].forEach(([p,st,url,label])=>{if(url){$(p).src=url;$(p).classList.remove("hidden");$(st).textContent=label;}});
    [["aadhaarFront",af],["aadhaarBack",ab],["panFront",pan]].forEach(([k,url])=>{if(url&&$("status-"+k))$("status-"+k).textContent="पहले से masked document सेव है — नया दस्तावेज़ चुनने पर ही बदलेगा।";});
    verificationLocation=data.latitude!=null&&data.longitude!=null?{latitude:data.latitude,longitude:data.longitude,accuracy_meters:data.accuracy_meters,captured_at:data.location_captured_at}:null;
    if($("verificationLocationStatus")) $("verificationLocationStatus").textContent=verificationLocation?"पुरानी GPS लोकेशन रिकॉर्ड में उपलब्ध है · "+Number(data.latitude).toFixed(6)+", "+Number(data.longitude).toFixed(6):"पुराने रिकॉर्ड में GPS उपलब्ध नहीं है।";
    if($("verificationNotes")) $("verificationNotes").value=data.notes||"";
    const fd=data.family_details||{};
    const familyMap={familyMotherName:"mother_name",familyMaritalStatus:"marital_status",familySpouseName:"spouse_name",familyMaidenVillage:"maiden_village",familyMaidenPost:"maiden_post",familyMaidenTehsil:"maiden_tehsil",familyMaidenDistrict:"maiden_district",familyMaidenState:"maiden_state",familyBrothers:"brothers_count",familySisters:"sisters_count",familyFatherInLaw:"father_in_law",familyMotherInLaw:"mother_in_law",familyBrothersInLaw:"brothers_in_law",familySistersInLaw:"sisters_in_law",familySons:"sons_count",familyDaughters:"daughters_count",familyChildrenNames:"children_names",familyOtherMembers:"other_members",familyOtherNotes:"other_notes"};
    Object.entries(familyMap).forEach(([id,key])=>{if($(id)&&fd[key]!=null)$(id).value=fd[key];});
    if($("verificationConsent")) $("verificationConsent").checked=!!data.consent_given;
    if($("openVerificationPdf")) $("openVerificationPdf").disabled=false;
    if($("saveCustomerVerification")) $("saveCustomerVerification").textContent="पुराना Verification Edit / Update करें";
    if(msg) {msg.textContent="पुराना Verification मिल गया। PDF देखें या आवश्यक बदलाव करके Update करें।";msg.className="message success";}
  } catch(error) { if(msg){msg.textContent="पुराना Verification लोड नहीं हुआ: "+(error?.message||String(error));msg.className="message error";} }
}
function openCustomerVerification(customerId) {
  if (!currentUser) return;
  stopVerificationCamera(); activateTab("customer-verification");
  const select=$("verificationCustomer"); if(select) select.value=customerId||"";
  loadCustomerVerification(customerId||"");
}
function captureVerificationGps() {
  const status = $("verificationLocationStatus");
  if (!navigator.geolocation) { status.textContent = "इस डिवाइस / Browser में GPS उपलब्ध नहीं है।"; return; }
  status.textContent = "GPS Location ली जा रही है…";
  navigator.geolocation.getCurrentPosition(position => {
    verificationLocation = {
      latitude: position.coords.latitude, longitude: position.coords.longitude,
      accuracy_meters: position.coords.accuracy, captured_at: new Date(position.timestamp || Date.now()).toISOString()
    };
    const accuracy = verificationLocation.accuracy_meters;
    const quality = accuracy <= 100 ? "अच्छी लोकेशन" : accuracy <= 500 ? "कमज़ोर लोकेशन" : "बहुत कमज़ोर GPS";
    status.textContent = quality + " · Accuracy " + Math.round(accuracy) + " मीटर · " +
      verificationLocation.latitude.toFixed(6) + ", " + verificationLocation.longitude.toFixed(6) +
      (accuracy > 100 ? " · बेहतर GPS के लिए खुले स्थान पर दोबारा Fetch करें।" : " · लोकेशन स्वीकार्य है।");
    status.style.color = accuracy <= 100 ? "#176b4b" : "#b45309";
  }, error => {
    verificationLocation = null;
    status.textContent = error.code === 1 ? "Location Permission नहीं मिली। Browser Settings में अनुमति दें।" : "GPS Location नहीं मिल सकी। खुले स्थान पर दोबारा प्रयास करें।";
  }, { enableHighAccuracy:true, timeout:20000, maximumAge:0 });
}
function verificationPdfHtml(customer, verification, photoUrl, homePhoto1Url, homePhoto2Url, aadhaarFrontUrl, aadhaarBackUrl, panFrontUrl, signatureUrl) {
  const maps = verification.latitude != null && verification.longitude != null
    ? "https://www.google.com/maps?q=" + encodeURIComponent(verification.latitude + "," + verification.longitude) : "";
  const accuracy = verification.accuracy_meters == null ? null : Number(verification.accuracy_meters);
  const accuracyLabel = accuracy == null ? "GPS उपलब्ध नहीं" : accuracy <= 100 ? "GOOD · अच्छी सटीकता" : accuracy <= 500 ? "FAIR · सीमित सटीकता" : "LOW · कमजोर GPS";
  const accuracyNote = accuracy == null
    ? "इस सत्यापन में GPS लोकेशन रिकॉर्ड नहीं हुई।"
    : accuracy <= 100
      ? "GPS सटीकता 100 मीटर के भीतर है।"
      : "चेतावनी: GPS सटीकता 100 मीटर से अधिक है। यह लोकेशन अनुमानित हो सकती है। खुले स्थान पर दोबारा GPS लेकर सत्यापन अपडेट करें।";
  const img = photoUrl
    ? '<img class="customer-photo" src="' + photoUrl + '" alt="Customer verification photo">'
    : '<div class="customer-photo photo-placeholder">CUSTOMER PHOTO NOT AVAILABLE</div>';
  const homePhotos = `<section class="section"><div class="section-head">CUSTOMER HOUSE PHOTOGRAPHS</div><div class="home-photo-grid"><div><img src="${homePhoto1Url}" alt="House front view"><b>घर की फोटो 1 — सामने से</b></div><div><img src="${homePhoto2Url}" alt="House second angle"><b>घर की फोटो 2 — दूसरा एंगल</b></div></div></section>`;
  const fd=verification.family_details||{};
  const familyLabels={mother_name:"माता का नाम",marital_status:"वैवाहिक स्थिति",spouse_name:"पति / पत्नी",maiden_village:"मूल परिवार का गाँव / शहर",maiden_post:"मूल परिवार का पोस्ट",maiden_tehsil:"मूल परिवार की तहसील",maiden_district:"मूल परिवार का जिला",maiden_state:"मूल परिवार का राज्य",brothers_count:"भाई",sisters_count:"बहनें",father_in_law:"ससुर",mother_in_law:"सास",brothers_in_law:"देवर",sisters_in_law:"ननद",sons_count:"पुत्र",daughters_count:"पुत्रियाँ",children_names:"बच्चों के नाम",other_members:"अन्य परिवार सदस्य",other_notes:"अन्य जानकारी"};
  const familyRows=Object.entries(familyLabels).filter(([key])=>fd[key]!==undefined&&fd[key]!==null&&String(fd[key]).trim()!=="").map(([key,label])=>'<div class="line"><span class="label">'+label+'</span><span class="value">'+esc(fd[key])+'</span></div>').join("");
  const familySection=familyRows?'<section class="section family-section"><div class="section-head">मूल परिवार का विवरण · पारिवारिक जानकारी</div><div class="family-intro">ग्राहक द्वारा उपलब्ध कराई गई पारिवारिक जानकारी</div><div class="rows family-rows">'+familyRows+'</div></section>':"";
  const identityDocs = `<section class="section identity-section"><div class="section-head">IDENTITY DOCUMENTS · MASKED COPIES</div><div class="identity-grid"><div><img src="${aadhaarFrontUrl}" alt="Masked Aadhaar Front"><b>Aadhaar Front — Masked</b></div><div><img src="${aadhaarBackUrl}" alt="Masked Aadhaar Back"><b>Aadhaar Back — Masked</b></div>${panFrontUrl?`<div><img src="${panFrontUrl}" alt="PAN Front"><b>PAN Card — Front</b></div>`:""}</div><p class="privacy-note">Aadhaar numbers are masked in the saved copies. PAN card is shown as uploaded. Original unmasked Aadhaar files are not stored.</p></section>`;
  const verificationId = verification.id || verification.verification_id || "—";
  const signatureBlock = signatureUrl ? '<img src="' + signatureUrl + '" alt="Customer Signature" style="display:block;width:auto;max-width:32mm;height:auto;max-height:10mm;object-fit:contain;margin:0 auto 3px">' : '<div style="height:10mm;display:flex;align-items:center;justify-content:center;color:#87958d;font-size:8px">हस्ताक्षर अपलोड नहीं किए गए</div>';
  const verifiedAt = formatDate(verification.verified_at || new Date().toISOString());
  const gpsTone = accuracy == null || accuracy > 100 ? "warning" : "good";
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${esc(document.baseURI)}"><title>AJSF Customer Verification - ${esc(formatCustomerId(customer.customer_code))} - ${esc(customer.full_name || "Customer")}</title><style>
  @page{size:A4 portrait;margin:7mm}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#fff}
  body{font-family:Arial,"Noto Sans Devanagari",sans-serif;color:#1d3028;font-size:8.5px;line-height:1.22}
  .sheet{width:100%;max-width:196mm;margin:0 auto}
  .pdf-page{width:100%;min-height:282mm;position:relative}
  .pdf-page+.pdf-page{break-before:page;page-break-before:always;padding-top:2mm}
  .page-kicker{font-size:9px;font-weight:800;letter-spacing:.7px;color:#174c3c;background:#edf5f0;border-left:3px solid #23805e;padding:7px 10px;margin:0 0 8px;border-radius:4px}
  .masthead{display:flex;align-items:center;gap:13px;padding:0 0 10px;border-bottom:3px solid #174c3c}
  .logo-mark{width:46px;height:46px;flex:0 0 46px;border:2px solid #174c3c;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#174c3c;font-size:11px;font-weight:900;letter-spacing:.3px;background:#f0f7f2}
  .brand-name{font-size:17px;font-weight:800;letter-spacing:.2px;color:#123f35;line-height:1.2}
  .brand-tag{font-size:9px;letter-spacing:1px;color:#527367;font-weight:700;margin-top:5px}
  .doc-meta{margin-left:auto;text-align:right;font-size:9px;color:#65766e}
  .doc-meta strong{display:block;color:#174c3c;font-size:10px;margin-bottom:3px}
  .title-wrap{text-align:center;padding:6px 0 5px}
  .eyebrow{font-size:8px;letter-spacing:1.5px;color:#6b8579;font-weight:700}
  h1{font-size:13px;letter-spacing:.5px;color:#123f35;margin:3px 0 0}
  .subtitle{font-size:9px;color:#6a7d73;margin-top:3px}
  .customer-card{display:grid;grid-template-columns:48mm 1fr;gap:10px;padding:9px;border:1px solid #d8e4dc;border-radius:8px;background:#fbfdfb;align-items:stretch}
  .photo-frame{border:1px solid #cbd9d0;border-radius:5px;background:#eef4f0;padding:3px;display:flex;align-items:center;justify-content:center;min-height:66mm}
  .customer-photo{display:block;width:100%;height:64mm;object-fit:contain;object-position:center;border-radius:3px;background:#edf3ef}
  .home-photo-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.home-photo-grid img{width:100%;height:66mm;object-fit:contain;border:1px solid #cbd9d0;border-radius:5px}.home-photo-grid b{display:block;text-align:center;font-size:8px;margin-top:4px;color:#52685d}.photo-placeholder{display:flex;align-items:center;justify-content:center;text-align:center;color:#74857c;font-size:10px;font-weight:700;letter-spacing:.5px;padding:10px}
  .photo-caption{text-align:center;font-size:8px;color:#62766b;margin-top:5px;font-weight:700}
  .details{min-width:0}
  .section-title{display:flex;align-items:center;gap:7px;color:#174c3c;font-size:10px;font-weight:800;letter-spacing:.5px;margin:0 0 6px}
  .section-title:before{content:"";width:3px;height:13px;background:#23805e;border-radius:2px}
  .detail-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
  .detail{padding:4px 6px;border:1px solid #e2eae5;border-radius:5px;background:#fff;min-width:0}
  .detail.wide{grid-column:1/-1}
  .detail small{display:block;color:#718278;font-size:8px;margin-bottom:2px}
  .detail strong{display:block;color:#253a30;font-size:10px;overflow-wrap:anywhere}
  .section{margin-top:12px}
  .section-head{font-size:8.5px;font-weight:800;color:#174c3c;padding:8px 10px;background:#edf5f0;border:1px solid #d9e7dd;border-left:3px solid #23805e;border-radius:4px;margin-bottom:5px;letter-spacing:.35px}
  .rows{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
  .line{display:grid;grid-template-columns:90px 1fr;gap:7px;padding:6px 4px;border-bottom:1px solid #e7ede9;min-width:0}
  .label{color:#64766c;font-weight:700}
  .value{color:#263a30;overflow-wrap:anywhere}
  .gps-panel{padding:9px 11px;border:1px solid ${gpsTone==="warning"?"#e8c58b":"#b9d9c7"};background:${gpsTone==="warning"?"#fff8eb":"#f0f8f3"};border-radius:5px;margin-top:7px}
  .gps-panel strong{display:block;color:${gpsTone==="warning"?"#89520c":"#176b4b"};font-size:10px}
  .gps-panel p{margin:3px 0 0;color:#665b49;font-size:8.5px}
  .map-link{display:inline-block;color:#176b4b;font-weight:700;text-decoration:underline}
  .verification-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .verification-grid .detail{padding:10px 12px}
  .signatures{display:grid;grid-template-columns:1fr 1fr;gap:25px;margin:22px 4px 0}
  .signature{border-top:1px solid #65766d;text-align:center;padding-top:6px;color:#4c6257;font-size:9px;min-height:25px}
  .footer{margin-top:7px;padding-top:5px;border-top:1px solid #dce6df;display:flex;justify-content:space-between;gap:12px;color:#738279;font-size:8px}
  .footer strong{color:#174c3c}
  .actions{display:flex;justify-content:center;gap:8px;margin:8px 0;flex-wrap:wrap}.pdf-toolbar{position:sticky;top:0;z-index:999;background:#fff;padding:8px;border-bottom:1px solid #dce6df}.pdf-toolbar button{min-height:40px}.pdf-toolbar .back-button{background:#52665c}
  .actions button{border:0;border-radius:5px;background:#174c3c;color:#fff;padding:9px 18px;font-weight:700;cursor:pointer}
  .identity-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px!important;align-items:start}\n  .family-section{padding:10px 12px 12px;border:1px solid #d8e7de;border-radius:8px;background:linear-gradient(135deg,#f4faf6 0%,#fff 72%);box-shadow:0 2px 7px #174c3c0c}\n  .family-section .section-head{font-size:11px;padding:10px 12px;margin-bottom:7px}\n  .family-intro{font-size:9px;color:#718278;margin:0 2px 7px}\n  .family-rows{gap:2px 18px}\n  .family-rows .line{grid-template-columns:minmax(100px,42%) 1fr;gap:8px;padding:7px 6px;border:1px solid #e5eee8;border-radius:4px;background:#fff;margin-bottom:3px}\n  .family-rows .label{font-size:10px;color:#466557}\n  .family-rows .value{font-size:11px;font-weight:700;color:#1f3d30}\n  .identity-grid img{height:48mm!important;max-height:48mm!important}
  .identity-grid>div{min-width:0;break-inside:avoid;page-break-inside:avoid}
  .identity-grid img{display:block!important;width:100%!important;height:66mm!important;max-height:66mm!important;object-fit:contain!important;object-position:center!important;border:1px solid #cbd9d0;border-radius:4px;background:#fff}
  .identity-grid b{display:block;text-align:center;font-size:7px;margin-top:2px;color:#52685d}
  .privacy-note{font-size:7px;color:#52685d;margin:3px 0 0}
  .identity-section{break-inside:avoid;page-break-inside:avoid}
  .page-two-title{font-size:12px;color:#123f35;margin:0 0 8px;font-weight:800}
  .page-two-subtitle{font-size:8.5px;color:#6a7d73;margin:-4px 0 14px}\n  .page-two-title{font-size:14px;margin-bottom:10px}\n  .page-two-title~.page-two-subtitle{line-height:1.5}\n  .verification-grid{gap:11px}\n  .verification-grid .detail{padding:10px 12px}\n  .signature img{max-width:32mm!important;max-height:10mm!important;width:auto!important;height:auto!important;object-fit:contain!important}\n  .privacy-note{font-size:7.5px;margin:5px 0 0}
  .pdf-page-two{display:flex;flex-direction:column}\n  .pdf-page-two .signatures{margin-top:auto;padding-top:14mm}\n  .pdf-page-two .footer{margin-top:10mm;padding-top:8px}\n  @media print{.actions{display:none}.pdf-page{min-height:282mm!important;break-inside:avoid!important;page-break-inside:avoid!important}.pdf-page+.pdf-page{break-before:page!important;page-break-before:always!important}body{padding:0!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}.sheet{max-width:none!important;padding:0!important;box-shadow:none!important;border-radius:0!important}.identity-section,.identity-grid,.customer-card,.masthead,.title-wrap{break-inside:avoid!important;page-break-inside:avoid!important}}
  @media screen{body{padding:8px;background:#eef3f0}.sheet{background:#fff;padding:6mm;box-shadow:0 4px 24px #102b1d18;border-radius:8px}}
  </style></head><body><main class="sheet">
  <section class="pdf-page pdf-page-one"><header class="masthead"><div class="logo-mark" aria-label="AJSF">AJSF</div><div><div class="brand-name">ARK JAN SAMRIDDHI FOUNDATION</div><div class="brand-tag">SAPNE AAPKE SATH HAMARA</div></div><div class="doc-meta"><strong>OFFICIAL FIELD RECORD</strong>Customer Verification<br>Confidential Document</div></header>
  <div class="title-wrap"><div class="eyebrow">CUSTOMER DUE DILIGENCE & FIELD CHECK</div><h1>CUSTOMER VERIFICATION REPORT</h1><div class="subtitle">ग्राहक पहचान एवं फील्ड सत्यापन रिपोर्ट</div></div>
  <section class="customer-card"><div><div class="photo-frame">${img}</div><div class="photo-caption">CUSTOMER PHOTOGRAPH</div></div><div class="details"><div class="section-title">CUSTOMER PROFILE</div><div class="detail-grid">
    <div class="detail"><small>Customer ID</small><strong>${esc(formatCustomerId(customer.customer_code))}</strong></div>
    <div class="detail"><small>Customer Name</small><strong>${esc(customer.full_name)}</strong></div>
    <div class="detail"><small>Mobile Number</small><strong>${esc(customer.contact_number || "—")}</strong></div>
    <div class="detail"><small>Center / Group</small><strong>${esc(customer.center_name || "—")}</strong></div>
    <div class="detail"><small>Collection Day</small><strong>${esc(customer.collection_day || "—")}</strong></div>
    <div class="detail"><small>Area</small><strong>${esc(customer.area || "—")}</strong></div>
    <div class="detail wide"><small>Residential Address</small><strong>${esc(customer.address || "—")}</strong></div>
  </div></div></section>
  ${homePhotos}
  ${familySection}
  </section><section class="pdf-page pdf-page-two"><div class="page-kicker">AJSF CUSTOMER VERIFICATION · FIELD RECORD</div><div class="page-two-title">FIELD DOCUMENTS & VERIFICATION</div><div class="page-two-subtitle">पहचान दस्तावेज़, GPS लोकेशन और सत्यापन रिकॉर्ड</div>
  ${identityDocs}
  <section class="section"><div class="section-head">FIELD GPS & LOCATION VERIFICATION</div><div class="rows">
    <div class="line"><span class="label">Latitude</span><span class="value">${verification.latitude ?? "Not captured"}</span></div>
    <div class="line"><span class="label">Longitude</span><span class="value">${verification.longitude ?? "Not captured"}</span></div>
    <div class="line"><span class="label">GPS Accuracy</span><span class="value">${accuracy == null ? "Not available" : Math.round(accuracy) + " metres"}</span></div>
    <div class="line"><span class="label">Map Location</span><span class="value">${maps ? '<a class="map-link" href="' + maps + '">Open in Google Maps</a>' : "Not captured"}</span></div>
  </div><div class="gps-panel"><strong>${accuracyLabel}</strong><p>${esc(accuracyNote)} GPS Accuracy डिवाइस और नेटवर्क के अनुसार बदल सकती है; यह वास्तविक रूप से रिकॉर्ड की गई रीडिंग है।</p></div></section>
  <section class="section"><div class="section-head">VERIFICATION RECORD & CONSENT</div><div class="verification-grid">
    <div class="detail"><small>Verification Date & Time</small><strong>${esc(verifiedAt)}</strong></div>
    <div class="detail"><small>Verified By</small><strong>${esc(verification.verified_by_name || "AJSF Staff")}</strong></div>
    <div class="detail"><small>Verification Reference</small><strong>${esc(String(verificationId).slice(0,18))}</strong></div>
    <div class="detail"><small>Customer Consent</small><strong>Recorded</strong></div>
    <div class="detail wide"><small>Field Officer Remarks</small><strong>${esc(verification.notes || "No additional remarks")}</strong></div>
  </div></section>
  <div class="signatures"><div class="signature">${signatureBlock}Customer Signature</div><div class="signature">Verified By / AJSF Representative</div></div>
  <footer class="footer"><span><strong>AJSF CUSTOMER VERIFICATION</strong><br>यह दस्तावेज़ ग्राहक की सहमति से रिकॉर्ड किए गए विवरण पर आधारित है।</span><span>Generated by AJSF Online<br>Keep this record confidential</span></footer>
  <div class="actions pdf-toolbar"><button type="button" class="back-button" onclick="if(window.AJSFNativeWindow&&window.AJSFNativeWindow.close){window.AJSFNativeWindow.close()}else{window.close()}">← वापस जाएँ</button><button type="button" onclick="window.print()">PDF डाउनलोड करें</button><button type="button" onclick="window.print()">Print करें</button></div>
  </section></main></body></html>`;
}
async function openVerificationPdf(verificationId, existingWindow) {
  const id = verificationId || lastVerificationId;
  if (!id) return showMessage("पहले Customer Verification सेव करें।","warn");
  const nativePrint = !!(window.AJSFNativeDownload && typeof window.AJSFNativeDownload.printHtml === "function");
  const win = nativePrint ? null : (existingWindow || window.open("", "_blank"));
  if (!nativePrint && !win) return showMessage("Popup blocked है। Popups Allow करके PDF बटन दोबारा दबाएँ।","warn");
  try {
    const {data,error}=await supabase.from("customer_verifications").select("*").eq("id",id).single();
    if(error) throw error;
    const customer=customers.find(c=>c.id===data.customer_id);
    if(!customer) throw new Error("ग्राहक रिकॉर्ड नहीं मिला।");
    const signPhoto=async path=>{if(!path) return "";const signed=await supabase.storage.from("customer-verification").createSignedUrl(path,300);if(signed.error) throw signed.error;return signed.data.signedUrl;};
    const [photoUrl,homePhoto1Url,homePhoto2Url,aadhaarFrontUrl,aadhaarBackUrl,panFrontUrl,signatureUrl]=await Promise.all([signPhoto(data.photo_path),signPhoto(data.home_photo1_path),signPhoto(data.home_photo2_path),signPhoto(data.aadhaar_front_masked_path),signPhoto(data.aadhaar_back_masked_path),signPhoto(data.pan_front_masked_path),signPhoto(data.customer_signature_path)]);
    const reportHtml=verificationPdfHtml(customer,data,photoUrl,homePhoto1Url,homePhoto2Url,aadhaarFrontUrl,aadhaarBackUrl,panFrontUrl,signatureUrl);
    if(nativePrint) {
      const style=reportHtml.match(/<style>([\s\S]*?)<\/style>/i)?.[1] || "";
      const body=reportHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || "";
      const title="AJSF-Customer-Verification-"+formatCustomerId(customer.customer_code);
      const result=window.AJSFNativeDownload.printHtml(title,body,style);
      if(result!=="OK") throw new Error(result || "Android Print शुरू नहीं हो पाया।");
      const msg=$("verificationMessage");
      if(msg) {msg.textContent="Verification रिपोर्ट तैयार है। Print स्क्रीन में “Save as PDF” चुनें।";msg.className="message success";}
    } else {
      win.document.open(); win.document.write(reportHtml); win.document.close();
    }
  } catch(err) { if(win&&!win.closed)win.close(); showMessage("PDF नहीं खुली: "+(err?.message||String(err)),"error"); }
}
async function submitCustomerVerification(event) {
  event.preventDefault();
  const btn=$("saveCustomerVerification");
  const customerId=$("verificationCustomer").value;
  const customer=customers.find(c=>c.id===customerId);
  if(!customer) return showMessage("ग्राहक चुनें।","warn");
  const old=existingCustomerVerification && existingCustomerVerification.customer_id===customerId ? existingCustomerVerification : null;
  if(!verificationPhotoFile && !old?.photo_path) return showMessage("ग्राहक की फोटो Camera या Gallery से चुनें।","warn");
  if((!verificationHomePhoto1&&!old?.home_photo1_path)||(!verificationHomePhoto2&&!old?.home_photo2_path)) return showMessage("घर की दोनों फोटो अनिवार्य हैं — सामने से और दूसरे एंगल से।","warn");
  if((!maskedIdentityDocs.aadhaarFront&&!old?.aadhaar_front_masked_path)||(!maskedIdentityDocs.aadhaarBack&&!old?.aadhaar_back_masked_path)||(!maskedIdentityDocs.panFront&&!old?.pan_front_masked_path)) return showMessage("Aadhaar Front, Aadhaar Back और PAN Front — तीनों की masked copy आवश्यक है।", "warn");
  if(!$("verificationConsent").checked) return showMessage("ग्राहक की सहमति आवश्यक है।","warn");
  const autoPdfWindow=(window.AJSFNativeDownload && typeof window.AJSFNativeDownload.printHtml==="function") ? null : window.open("about:blank","_blank");
  setBusy(btn,true,old?"Verification अपडेट हो रहा है…":"Verification सेव हो रहा है…");
  const uploadedPaths=[];
  try {
    const uploadPhoto=async(file,label)=>{if(!file)return null;const safeFile=await compressVerificationImage(file);const p=customerId+"/"+crypto.randomUUID()+".jpg";const up=await supabase.storage.from("customer-verification").upload(p,safeFile,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});if(up.error)throw new Error(label+" अपलोड नहीं हुई: "+up.error.message);uploadedPaths.push(p);return p;};
    // Upload one at a time to avoid exhausting Android WebView memory/network on several camera photos.
    const path=await uploadPhoto(verificationPhotoFile,"ग्राहक की फोटो");
    const home1Path=await uploadPhoto(verificationHomePhoto1,"घर की पहली फोटो");
    const home2Path=await uploadPhoto(verificationHomePhoto2,"घर की दूसरी फोटो");
    const aadhaarFrontPath=await uploadPhoto(maskedIdentityDocs.aadhaarFront,"Aadhaar Front");
    const aadhaarBackPath=await uploadPhoto(maskedIdentityDocs.aadhaarBack,"Aadhaar Back");
    const panFrontPath=await uploadPhoto(maskedIdentityDocs.panFront,"PAN Front");
    const signaturePath=await uploadPhoto(verificationSignatureFile,"हस्ताक्षर");
    const record={
      customer_id:customerId,photo_path:path||old?.photo_path||null,home_photo1_path:home1Path||old?.home_photo1_path||null,home_photo2_path:home2Path||old?.home_photo2_path||null,
      aadhaar_front_masked_path:aadhaarFrontPath||old?.aadhaar_front_masked_path||null,aadhaar_back_masked_path:aadhaarBackPath||old?.aadhaar_back_masked_path||null,pan_front_masked_path:panFrontPath||old?.pan_front_masked_path||null,
      customer_signature_path:signaturePath||old?.customer_signature_path||null,
      latitude:verificationLocation?.latitude ?? old?.latitude ?? null,longitude:verificationLocation?.longitude ?? old?.longitude ?? null,
      accuracy_meters:verificationLocation?.accuracy_meters ?? old?.accuracy_meters ?? null,location_captured_at:verificationLocation?.captured_at ?? old?.location_captured_at ?? null,
      consent_given:true,consent_text:"Customer was informed about photo and field GPS collection and consented.",
      family_details:(()=>{const map={familyMotherName:"mother_name",familyMaritalStatus:"marital_status",familySpouseName:"spouse_name",familyMaidenVillage:"maiden_village",familyMaidenPost:"maiden_post",familyMaidenTehsil:"maiden_tehsil",familyMaidenDistrict:"maiden_district",familyMaidenState:"maiden_state",familyBrothers:"brothers_count",familySisters:"sisters_count",familyFatherInLaw:"father_in_law",familyMotherInLaw:"mother_in_law",familyBrothersInLaw:"brothers_in_law",familySistersInLaw:"sisters_in_law",familySons:"sons_count",familyDaughters:"daughters_count",familyChildrenNames:"children_names",familyOtherMembers:"other_members",familyOtherNotes:"other_notes"};const out={};Object.entries(map).forEach(([id,key])=>{const v=$(id)?.value?.trim();if(v)out[key]=v;});return out;})(),
      verified_by:currentUser.id,verified_by_name:profile?.full_name||null,notes:$("verificationNotes").value.trim()||null
    };
    let saved;
    if(old) {
      saved=await supabase.from("customer_verifications").update(record).eq("id",old.id).eq("customer_id",customerId).select("id").maybeSingle();
    } else {
      saved=await supabase.from("customer_verifications").insert(record).select("id").maybeSingle();
    }
    if(saved.error) throw saved.error;
    if(!saved.data?.id) throw new Error(old
      ? "अपडेट के लिए रिकॉर्ड वापस नहीं मिला। संभव है आपके लॉगिन को इस रिकॉर्ड पर UPDATE अनुमति न हो (RLS policy जाँचें)।"
      : "रिकॉर्ड सेव हुआ या नहीं, इसकी पुष्टि नहीं मिली। कृपया ग्राहक का Verification History जाँचें; दोबारा सेव करने से पहले रिकॉर्ड मौजूद है या नहीं देखें।");
    const replaced=[["photo_path",path],["home_photo1_path",home1Path],["home_photo2_path",home2Path],["aadhaar_front_masked_path",aadhaarFrontPath],["aadhaar_back_masked_path",aadhaarBackPath],["pan_front_masked_path",panFrontPath],["customer_signature_path",signaturePath]].filter(([key,next])=>next&&old?.[key]).map(([key])=>old[key]);
    if(replaced.length) await supabase.storage.from("customer-verification").remove(replaced);
    const {data:oldFiles,error:historyReplaceError}=await supabase.rpc("replace_customer_verification_history",{p_customer_id:customerId,p_keep_id:saved.data.id});
    if(historyReplaceError) throw historyReplaceError;
    const obsoletePaths=(oldFiles||[]).flatMap(row=>Object.values(row||{}).filter(Boolean));
    if(obsoletePaths.length) { const cleanup=await supabase.storage.from("customer-verification").remove(obsoletePaths); if(cleanup.error) console.warn("Old verification storage cleanup needed:",cleanup.error); }
    lastVerificationId=saved.data.id;
    $("openVerificationPdf").disabled=false;
    $("verificationMessage").textContent=old?"पुराना Customer Verification सफलतापूर्वक अपडेट हो गया।":"Customer Verification सेव हो गया। PDF तैयार है।";
    $("verificationMessage").className="message success";
    try {
      await openVerificationPdf(lastVerificationId,autoPdfWindow);
    } catch(pdfError) {
      console.warn("Verification saved, but PDF could not be opened:",pdfError);
      $("verificationMessage").textContent += " रिकॉर्ड सेव है, लेकिन PDF नहीं खुली। PDF बटन से दोबारा खोलें।";
      if(autoPdfWindow&&!autoPdfWindow.closed) autoPdfWindow.close();
    }
    try { await loadCustomerVerification(customerId); }
    catch(refreshError) { console.warn("Verification saved; form refresh failed:",refreshError); }
  } catch(err) {
    if(uploadedPaths.length) await supabase.storage.from("customer-verification").remove(uploadedPaths);
    if(autoPdfWindow&&!autoPdfWindow.closed) autoPdfWindow.close();
    $("verificationMessage").textContent="Verification सेव / अपडेट नहीं हुआ: "+(err?.message||String(err));
    $("verificationMessage").className="message error";
  } finally { setBusy(btn,false); }
}

async function submitCustomer(event){
  event.preventDefault(); if(!canAdmin()) return showMessage("ग्राहक जोड़ने / Update करने का अधिकार केवल Admin को है।","warn");
  const form=event.currentTarget,btn=form.querySelector('[type="submit"]');const d=Object.fromEntries(new FormData(form));
  const row={customer_code:d.customer_code.trim(),full_name:d.full_name.trim(),center_name:d.center_name||null,contact_number:phone(d.contact_number)||null,area:d.area||null,address:d.address||null,collection_day:d.collection_day,assigned_collector:d.assigned_collector||currentUser.id};
  setBusy(btn,true);try{if(form.dataset.editCustomerId){const {error}=await supabase.rpc("admin_update_customer",{p_customer_id:form.dataset.editCustomerId,p_customer:row});if(error)throw error;resetCustomerEditForm();await loadAll();showMessage("ग्राहक विवरण सफलतापूर्वक Update हुआ।","success");}else{const {error}=await supabase.from("customers").insert({...row,created_by:currentUser.id,customer_status:"ACTIVE",recovery_status:"NOT_REQUIRED",is_active:true});if(error)throw error;resetCustomerEditForm();form.classList.add("hidden");await loadAll();showMessage("ग्राहक सफलतापूर्वक सेव हुआ।","success");}}catch(error){showMessage("ग्राहक सेव / Update नहीं हुआ: "+(error?.message||String(error)),"error");}finally{setBusy(btn,false);}
}
function formatCustomerId(value) { const raw=String(value ?? "").trim(); if(!raw) return "—"; return /^AJSF/i.test(raw) ? raw : "AJSF" + raw; }

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}


function advanceMarkerAmount(loan, weekNo) {
  const row=weeklyStatuses.find(x=>x.loan_id===loan.id && Number(x.week_no)===weekNo);
  if(row?.source_marker!==null && row?.source_marker!==undefined && String(row.source_marker).trim()!==""){
    const n=Number(String(row.source_marker).replace(/[,₹\s]/g,""));
    if(Number.isFinite(n)&&n>=0) return n;
  }
  return row?.is_paid ? Number(loan.emi_amount||0) : 0;
}

function addAdvanceMonths(date, months) {
  const base = new Date(date.getFullYear(), date.getMonth(), 1);
  base.setMonth(base.getMonth() + months);
  const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return new Date(base.getFullYear(), base.getMonth(), Math.min(date.getDate(), lastDay));
}
function advanceDueDate(loan, customer, installmentNo) {
  if (!loan?.disbursement_date || !Number.isFinite(Number(installmentNo)) || Number(installmentNo) < 1) return null;
  const parts = String(loan.disbursement_date).slice(0,10).split("-").map(Number);
  const disbursement = new Date(parts[0], parts[1]-1, parts[2]);
  disbursement.setHours(0,0,0,0);
  if (customer?.collection_day === "MONTHLY") return addAdvanceMonths(disbursement, Number(installmentNo));
  const days={Sunday:0,Monday:1,Tuesday:2,Wednesday:3,Thursday:4,Friday:5,Saturday:6};
  if (days[customer?.collection_day] === undefined) return null;
  let delta=(days[customer.collection_day]-disbursement.getDay()+7)%7;
  if(delta===0) delta=7;
  const first=new Date(disbursement);
  first.setDate(first.getDate()+delta+((Number(installmentNo)-1)*7));
  return first;
}
function advanceWeekInfo(loan, customer, paidAt) {
  if (!loan?.disbursement_date) return null;
  const monthly = customer?.collection_day === "MONTHLY";
  const days={Sunday:0,Monday:1,Tuesday:2,Wednesday:3,Thursday:4,Friday:5,Saturday:6};
  if (!monthly && days[customer?.collection_day] === undefined) return null;
  const date=new Date(paidAt);
  if(Number.isNaN(date.getTime())) return null;
  date.setHours(0,0,0,0);
  const parts=String(loan.disbursement_date).slice(0,10).split("-").map(Number);
  const disbursement=new Date(parts[0],parts[1]-1,parts[2]);
  disbursement.setHours(0,0,0,0);
  let installmentNo=1;
  if (monthly) {
    const monthDiff=(date.getFullYear()-disbursement.getFullYear())*12+(date.getMonth()-disbursement.getMonth());
    installmentNo=Math.max(1, monthDiff-(date.getDate()<disbursement.getDate()?1:0));
  } else {
    const first=advanceDueDate(loan,customer,1);
    installmentNo=Math.max(1,Math.floor((date-first)/604800000)+1);
  }
  installmentNo=Math.min(Number(loan.total_emis_required||24),installmentNo);
  const start=advanceDueDate(loan,customer,installmentNo);
  const end=advanceDueDate(loan,customer,installmentNo+1);
  if(!start||!end) return null;
  return {week:installmentNo,start,end,due:new Date(start),monthly};
}
async function processAdvanceForPayment(payment) {
  if(!payment?.id || !payment.loan_id || payment.is_reversal) return;
  const loan=loans.find(x=>x.id===payment.loan_id);
  const customer=customers.find(x=>x.id===payment.customer_id);
  const info=advanceWeekInfo(loan,customer,payment.paid_at);
  if(!info) return;
  const {data:rows,error}=await supabase.from("advance_ledger").select("*").eq("loan_id",loan.id).order("event_date");
  if(error) throw error;
  const entries=rows||[];
  advanceLedger=advanceLedger.filter(x=>x.loan_id!==loan.id).concat(entries);
  if(entries.some(x=>x.payment_id===payment.id && ["cash_applied","advance_received"].includes(x.entry_type))) { renderAdvanceBalanceInfo(); return; }

  const deposits=entries.filter(x=>x.entry_type==="advance_received").sort((a,b)=>new Date(a.event_date)-new Date(b.event_date));
  let cashLeft=Number(payment.amount||0);
  const newRows=[];

  for(let week=1;week<=info.week;week++){
    const due=advanceDueDate(loan,customer,week);
    const weekEnd=advanceDueDate(loan,customer,week+1);
    const marker=advanceMarkerAmount(loan,week);
    const weekEntries=entries.filter(x=>Number(x.applied_week_no)===week && ["cash_applied","advance_adjusted"].includes(x.entry_type));
    const weekEmi=Number(weekEntries.find(x=>Number(x.emi_amount_at_allocation)>0)?.emi_amount_at_allocation||loan.emi_amount||0);
    const priorPaymentRows=payments.filter(p=>p.loan_id===loan.id && !p.is_reversal && p.id!==payment.id && p.client_tx_id!==payment.client_tx_id).filter(p=>{
      const dt=new Date(p.paid_at);
      if(Number.isNaN(dt.getTime()) || dt<due || dt>=weekEnd) return false;
      const currentTime=new Date(payment.paid_at).getTime();
      const priorTime=dt.getTime();
      return priorTime<currentTime || (priorTime===currentTime && new Date(p.created_at||0)<new Date(payment.created_at||0));
    });
    const priorPayments=priorPaymentRows.reduce((n,p)=>n+Number(p.amount||0),0);
    const priorPaymentIds=new Set(priorPaymentRows.map(p=>p.id).filter(Boolean));
    const cashAppliedForWeek=entries.filter(x=>x.entry_type==="cash_applied" && Number(x.applied_week_no)===week).reduce((n,x)=>n+Number(x.amount||0),0);
    const cashAlreadyAllocatedFromWeek=entries.filter(x=>x.entry_type==="cash_applied" && priorPaymentIds.has(x.payment_id)).reduce((n,x)=>n+Number(x.amount||0),0);
    const receivedThisWeek=entries.filter(x=>x.entry_type==="advance_received" && Number(x.source_week_no)===week).reduce((n,x)=>n+Number(x.amount||0),0);
    const adjustedThisWeek=entries.filter(x=>x.entry_type==="advance_adjusted" && Number(x.applied_week_no)===week).reduce((n,x)=>n+Number(x.amount||0),0);
    const unallocatedPriorCash=Math.max(0,priorPayments-cashAlreadyAllocatedFromWeek-receivedThisWeek);
    let dueLeft=Math.max(0,weekEmi-marker-cashAppliedForWeek-unallocatedPriorCash-adjustedThisWeek);

    for(const deposit of deposits){
      if(dueLeft<=0) break;
      const used=entries.filter(x=>x.entry_type==="advance_adjusted" && x.source_entry_id===deposit.id).reduce((n,x)=>n+Number(x.amount||0),0)+newRows.filter(x=>x.entry_type==="advance_adjusted" && x.source_entry_id===deposit.id).reduce((n,x)=>n+Number(x.amount||0),0);
      const available=Math.max(0,Number(deposit.amount||0)-used);
      if(!available) continue;
      const amount=Math.min(available,dueLeft);
      const key="advance-adjusted:"+deposit.id+":"+week;
      if(!entries.some(x=>x.idempotency_key===key) && !newRows.some(x=>x.idempotency_key===key)){
        newRows.push({loan_id:loan.id,customer_id:customer.id,payment_id:payment.id,entry_type:"advance_adjusted",amount,event_date:payment.paid_at,source_week_no:deposit.source_week_no,applied_week_no:week,source_entry_id:deposit.id,collector_id:payment.collector_id||currentUser.id,idempotency_key:key,emi_amount_at_allocation:weekEmi,due_date:due.toISOString().slice(0,10),remarks:"Auto-adjusted against next due EMI"});
      }
      dueLeft-=amount;
    }

    if(cashLeft>0 && dueLeft>0){
      const amount=Math.min(cashLeft,dueLeft);
      const key="cash-applied:"+payment.client_tx_id+":"+week;
      newRows.push({loan_id:loan.id,customer_id:customer.id,payment_id:payment.id,entry_type:"cash_applied",amount,event_date:payment.paid_at,applied_week_no:week,collector_id:payment.collector_id||currentUser.id,idempotency_key:key,emi_amount_at_allocation:weekEmi,due_date:due.toISOString().slice(0,10),remarks:"Cash allocated to installment"});
      cashLeft-=amount;
    }
  }

  if(cashLeft>0){
    newRows.push({loan_id:loan.id,customer_id:customer.id,payment_id:payment.id,entry_type:"advance_received",amount:cashLeft,event_date:payment.paid_at,source_week_no:info.week,collector_id:payment.collector_id||currentUser.id,idempotency_key:"advance-received:"+payment.client_tx_id,emi_amount_at_allocation:Number(loan.emi_amount||0),remarks:"Excess collection stored as advance"});
  }
  if(newRows.length){
    const {data:inserted,error:insertError}=await supabase.from("advance_ledger").insert(newRows).select("*");
    if(insertError) throw insertError;
    advanceLedger=advanceLedger.filter(x=>x.loan_id!==loan.id).concat(entries,inserted||[]);
    renderAdvanceBalanceInfo();
  }
}

async function applyMaturedAdvances() {
  if(!navigator.onLine || !currentUser) return;
  const today=new Date(); today.setHours(0,0,0,0);
  for(const loan of loans){
    const customer=customers.find(c=>c.id===loan.customer_id);
    const current=advanceWeekInfo(loan,customer,today);
    if(!current) continue;
    const {data:entries,error}=await supabase.from("advance_ledger").select("*").eq("loan_id",loan.id).order("event_date");
    if(error || !entries?.length) continue;
    const deposits=entries.filter(x=>x.entry_type==="advance_received").sort((a,b)=>new Date(a.event_date)-new Date(b.event_date));
    const pending=[];
    for(let week=1;week<=current.week;week++){
      const due=advanceDueDate(loan,customer,week);
      if(!due || due>today) continue;
      const weekEntries=entries.filter(x=>Number(x.applied_week_no)===week && ["cash_applied","advance_adjusted"].includes(x.entry_type));
      const weekEmi=Number(weekEntries.find(x=>Number(x.emi_amount_at_allocation)>0)?.emi_amount_at_allocation||loan.emi_amount||0);
      const marker=advanceMarkerAmount(loan,week);
      const start=due, end=advanceDueDate(loan,customer,week+1);
      const weekPaymentRows=payments.filter(p=>p.loan_id===loan.id && !p.is_reversal).filter(p=>{const dt=new Date(p.paid_at);return !Number.isNaN(dt.getTime())&&dt>=start&&dt<end;});
      const cash=weekPaymentRows.reduce((n,p)=>n+Number(p.amount||0),0);
      const weekPaymentIds=new Set(weekPaymentRows.map(p=>p.id).filter(Boolean));
      const cashAppliedForWeek=entries.filter(x=>x.entry_type==="cash_applied"&&Number(x.applied_week_no)===week).reduce((n,x)=>n+Number(x.amount||0),0);
      const cashAllocatedFromWeek=entries.filter(x=>x.entry_type==="cash_applied"&&weekPaymentIds.has(x.payment_id)).reduce((n,x)=>n+Number(x.amount||0),0);
      const receivedThisWeek=entries.filter(x=>x.entry_type==="advance_received"&&Number(x.source_week_no)===week).reduce((n,x)=>n+Number(x.amount||0),0);
      const adjusted=entries.filter(x=>x.entry_type==="advance_adjusted"&&Number(x.applied_week_no)===week).reduce((n,x)=>n+Number(x.amount||0),0);
      const unallocatedCash=Math.max(0,cash-cashAllocatedFromWeek-receivedThisWeek);
      let dueLeft=Math.max(0,weekEmi-marker-cashAppliedForWeek-unallocatedCash-adjusted);
      for(const deposit of deposits){
        if(dueLeft<=0) break;
        const used=entries.filter(x=>x.entry_type==="advance_adjusted"&&x.source_entry_id===deposit.id).reduce((n,x)=>n+Number(x.amount||0),0)+pending.filter(x=>x.source_entry_id===deposit.id).reduce((n,x)=>n+Number(x.amount||0),0);
        const available=Math.max(0,Number(deposit.amount||0)-used);
        if(!available) continue;
        const amount=Math.min(available,dueLeft);
        const key="advance-adjusted:"+deposit.id+":"+week;
        if(!entries.some(x=>x.idempotency_key===key)&&!pending.some(x=>x.idempotency_key===key)){
          pending.push({loan_id:loan.id,customer_id:customer.id,payment_id:null,entry_type:"advance_adjusted",amount,event_date:due.toISOString(),source_week_no:deposit.source_week_no,applied_week_no:week,source_entry_id:deposit.id,collector_id:currentUser.id,idempotency_key:key,emi_amount_at_allocation:weekEmi,due_date:due.toISOString().slice(0,10),remarks:"Automatic scheduled advance adjustment"});
        }
        dueLeft-=amount;
      }
    }
    if(pending.length){
      const {data:inserted,error:insertError}=await supabase.from("advance_ledger").insert(pending).select("*");
      if(!insertError) advanceLedger=advanceLedger.filter(x=>x.loan_id!==loan.id).concat(inserted||[]);
    }
  }
  renderAdvanceBalanceInfo();
}

function renderAdvanceBalanceInfo() {
  const el=$("advanceBalanceInfo");
  if(!el) return;
  const loanId=$("payLoan")?.value;
  if(!loanId){el.textContent="Advance Balance: लोन चुनें";return;}
  const rows=advanceLedger.filter(x=>x.loan_id===loanId);
  const received=rows.filter(x=>x.entry_type==="advance_received").reduce((n,x)=>n+Number(x.amount||0),0);
  const adjusted=rows.filter(x=>x.entry_type==="advance_adjusted").reduce((n,x)=>n+Number(x.amount||0),0);
  el.textContent="Advance Received: "+money(received)+" · Adjusted: "+money(adjusted)+" · Available Balance: "+money(Math.max(0,received-adjusted));
}
function refreshPaymentCustomerOptions() {
  const select = $("payCustomer");
  if (!select) return;
  const day = String($("payCollectionDay")?.value || "").trim().toLocaleLowerCase();
  const currentCustomer = select.value;
  const activeLoanCustomerIds = new Set(
    loans.filter(l => l.status === "active" && l.is_archived !== true).map(l => l.customer_id)
  );
  const eligible = customers
    .filter(c => c.is_active !== false &&
      (c.customer_status || "ACTIVE") === "ACTIVE" &&
      activeLoanCustomerIds.has(c.id) &&
      day &&
      String(c.collection_day || "").trim().toLocaleLowerCase() === day)
    .sort((a,b) => String(a.full_name || "").localeCompare(String(b.full_name || ""), "hi"));
  select.innerHTML = `<option value="">${day ? "ग्राहक चुनें" : "पहले Collection Day चुनें"}</option>` +
    eligible.map(c => `<option value="${esc(c.id)}">${esc(formatCustomerId(c.customer_code))} · ${esc(c.full_name || "")}</option>`).join("");
  if (eligible.some(c => c.id === currentCustomer)) select.value = currentCustomer;
  else select.value = "";
  refreshLoanOptions();
  renderAdvanceBalanceInfo();
}

function refreshLoanOptions() {
  const customerId = $("payCustomer")?.value || "";
  const select = $("payLoan");
  if (!select) return;
  const currentLoan = select.value;
  const eligible = customerId
    ? loans.filter(l => l.customer_id === customerId && l.status === "active" && l.is_archived !== true)
    : [];
  select.innerHTML = `<option value="">लोन चुनें</option>` +
    eligible.map(l => `<option value="${esc(l.id)}">${esc(l.loan_reference)} · ${money(l.loan_amount)}</option>`).join("");
  if (eligible.some(l => l.id === currentLoan)) select.value = currentLoan;
}

function showReceipt(payment, customer, loan) {
  lastReceipt = { payment, customer, loan };
  const receiptNo = payment.id ? payment.id.slice(0, 8).toUpperCase() : payment.client_tx_id.slice(0, 8).toUpperCase();
  $("receiptContent").innerHTML = `
    <div class="receipt-brand"><img src="./assets/ajsf-logo.png" alt="AJSF Logo" class="receipt-logo"><div><h2>ARK JAN SAMRIDDHI FOUNDATION</h2><p>SAPNE AAPKE SATH HAMARA</p></div></div>
    <div class="receipt-title">PAYMENT RECEIPT <span>रसीद</span></div>
    <div class="receipt-meta"><span>Receipt No.: <b>${esc(receiptNo)}</b></span><span>Date: <b>${esc(formatDate(payment.paid_at))}</b></span></div>
    <div class="receipt-grid">
      <div><small>Customer ID</small><b>${esc(formatCustomerId(customer.customer_code))}</b></div>
      <div><small>Customer Name</small><b>${esc(customer.full_name)}</b></div>
      <div><small>Center</small><b>${esc(customer.center_name || "—")}</b></div>
      <div><small>Mobile</small><b>${esc(phone(customer.contact_number) || "—")}</b></div>
      <div><small>Loan Reference</small><b>${esc(loan.loan_reference)}</b></div>
      <div><small>Payment Mode</small><b>${esc(payment.payment_mode.toUpperCase().replace("_", " "))}</b></div>
    </div>
    <div class="receipt-amount"><div class="receipt-amount-label">AMOUNT RECEIVED <span>प्राप्त राशि</span></div><strong>${money(payment.amount)}</strong><div class="receipt-amount-words"><div><b>In Words:</b> ${esc(amountInWords(payment.amount))}</div><div><b>शब्दों में:</b> ${esc(amountInWords(payment.amount,true))}</div></div></div>
    <p class="receipt-remarks">Advance Added: ${money(advanceLedger.filter(x=>x.payment_id===payment.id && x.entry_type==="advance_received").reduce((sum,x)=>sum+Number(x.amount||0),0))} · Advance Adjusted: ${money(advanceLedger.filter(x=>x.payment_id===payment.id && x.entry_type==="advance_adjusted").reduce((sum,x)=>sum+Number(x.amount||0),0))}</p>
    <p class="receipt-remarks">Remarks: ${esc(payment.remarks || "—")}</p>
    <div class="receipt-footer"><span>Customer Signature</span><span>Authorized Collector</span></div>
    <p class="receipt-note">${payment.offline_pending ? "यह Offline Entry है। इंटरनेट आने पर भुगतान AJSF ONLINE में Sync होगा।" : "यह कंप्यूटर जनरेटेड रसीद है। भुगतान रिकॉर्ड AJSF ONLINE में सेव है।"}</p>`;
  $("receiptPanel").classList.remove("hidden");
  $("receiptPanel").scrollIntoView({ behavior: "smooth", block: "start" });
}
async function submitPayment(event) {
  event.preventDefault();
  const form = event.currentTarget, btn = form.querySelector('[type="submit"]');
  const d = Object.fromEntries(new FormData(form));
  const loan = loans.find(x => x.id === d.loan_id && x.status === "active");
  const customer = customers.find(x => x.id === d.customer_id);
  const amount = Number(d.amount);
  if (!loan || !customer || loan.customer_id !== customer.id) return showMessage("सही ग्राहक और उसी ग्राहक का Active Loan चुनें।", "warn");
  if (!Number.isFinite(amount) || amount <= 0) return showMessage("भुगतान राशि शून्य से अधिक दर्ज करें।", "warn");
  if (!d.payment_date) return showMessage("भुगतान की तारीख चुनें।", "warn");
  const paidAt = new Date(`${d.payment_date}T12:00:00`).toISOString();
  const row = {
    loan_id: loan.id,
    customer_id: customer.id,
    amount,
    paid_at: paidAt,
    payment_mode: d.payment_mode,
    collector_id: currentUser.id,
    remarks: d.remarks?.trim() || null
  };
  row.client_tx_id = crypto.randomUUID();
  setBusy(btn, true, "भुगतान सेव हो रहा है…");
  if (!navigator.onLine) {
    try {
      await queuePayment({client_tx_id:row.client_tx_id, collector_id:currentUser.id, payload:row, queued_at:new Date().toISOString()});
      const queued = {...row, id:null, offline_pending:true};
      payments.unshift(queued);
      renderData();
      form.reset(); $("paymentDate").value = localDateValue(); refreshLoanOptions();
      showReceipt(queued, customer, loan);
      await refreshConnectionStatus();
      setBusy(btn, false);
      return showMessage("भुगतान इस डिवाइस में सुरक्षित है। इंटरनेट आते ही अपने आप Sync होगा।", "warn");
    } catch (queueError) {
      setBusy(btn, false);
      return showMessage("Offline भुगतान सुरक्षित नहीं हो पाया: " + queueError.message, "error");
    }
  }
  let { data, error } = await supabase.from("payments").insert(row)
    .select("id, client_tx_id, customer_id, loan_id, collector_id, amount, paid_at, payment_mode, remarks").single();
  if (error) {
    // A previous request may have reached the database even if the browser lost its response.
    const existing = await supabase.from("payments")
      .select("id, client_tx_id, customer_id, loan_id, collector_id, amount, paid_at, payment_mode, remarks")
      .eq("client_tx_id", row.client_tx_id).maybeSingle();
    if (!existing.error && existing.data) { data = existing.data; error = null; }
  }
  setBusy(btn, false);
  if (error && (!navigator.onLine || /failed to fetch|network|load failed|fetch failed/i.test(error.message || ""))) {
    try {
      await queuePayment({client_tx_id:row.client_tx_id, collector_id:currentUser.id, payload:row, queued_at:new Date().toISOString()});
      const queued = {...row, id:null, offline_pending:true};
      payments.unshift(queued); renderData(); form.reset(); $("paymentDate").value = localDateValue(); refreshLoanOptions();
      showReceipt(queued, customer, loan); await refreshConnectionStatus(); setBusy(btn, false);
      return showMessage("Network नहीं मिला। भुगतान इस डिवाइस में सुरक्षित है और इंटरनेट आते ही Sync होगा।", "warn");
    } catch (queueError) {
      setBusy(btn, false);
      return showMessage("भुगतान सेव नहीं हुआ और Offline Backup भी नहीं बन पाया: " + queueError.message, "error");
    }
  }
  if (error) {
    setBusy(btn, false);
    return showMessage("भुगतान सेव नहीं हुआ: " + error.message, "error");
  }
  try { await processAdvanceForPayment(data); } catch (advanceError) { console.error("Advance ledger update failed",advanceError); }
  payments = payments.filter(p => p.client_tx_id !== data.client_tx_id);
  payments.unshift(data);
  renderData();
  form.reset();
  $("paymentDate").value = localDateValue();
  refreshLoanOptions();
  showReceipt(data, customer, loan);
  await refreshConnectionStatus();
  showMessage("भुगतान सफलतापूर्वक सेव हुआ। रसीद नीचे उपलब्ध है।", "success");
}
async function renderReceiptCancellationRequests() {
  const body = $("receiptCancellationRows");
  if (!body) return;
  const rows = receiptCancellationRequests.map(r => {
    const payment = payments.find(p => p.id === r.payment_id);
    const customer = customers.find(c => c.id === r.customer_id);
    const collector = r.collector_id === currentUser?.id ? (profile?.full_name || "आप") : "Collector";
    const status = r.status === "pending" ? "Pending" : r.status === "approved" ? "Approved / रद्द" : "Rejected";
    const actions = canAdmin() && r.status === "pending"
      ? `<button type="button" data-receipt-review="approve" data-request-id="${esc(r.id)}">Approve & Cancel</button> <button type="button" class="secondary" data-receipt-review="reject" data-request-id="${esc(r.id)}">Reject</button>`
      : "";
    return `<tr><td>${esc((r.payment_id || "").slice(0,8).toUpperCase())}</td><td>${esc(formatCustomerId(customer?.customer_code))} · ${esc(customer?.full_name || "—")}</td><td>${money(payment?.amount)}</td><td>${esc(formatDate(r.created_at))}</td><td>${esc(r.reason)}</td><td>${esc(collector)}</td><td>${esc(status)}</td><td>${esc(r.admin_note || "—")}</td><td>${actions}</td></tr>`;
  }).join("");
  body.innerHTML = rows || `<tr><td colspan="9" class="empty">अभी कोई Receipt Cancellation Request नहीं है।</td></tr>`;
}
async function requestReceiptCancellation(paymentId) {
  const payment = payments.find(p => p.id === paymentId);
  if (!payment || payment.is_reversal || payment.offline_pending) return showMessage("यह रसीद Request के लिए उपलब्ध नहीं है।", "warn");
  if (payment.collector_id !== currentUser.id) return showMessage("आप केवल अपनी दर्ज की गई रसीद की Request कर सकते हैं।", "warn");
  const reason = window.prompt("रसीद गलत कटने का कारण लिखें (कम से कम 5 अक्षर):");
  if (reason === null) return;
  if (reason.trim().length < 5) return showMessage("कृपया गलती का पूरा कारण लिखें।", "warn");
  const {error} = await supabase.from("receipt_cancellation_requests").insert({
    payment_id:payment.id, customer_id:payment.customer_id, collector_id:currentUser.id, reason:reason.trim()
  });
  if (error) return showMessage("Request सेव नहीं हुई: " + error.message, "error");
  const refreshed = await supabase.from("receipt_cancellation_requests").select("*").order("created_at",{ascending:false});
  if (!refreshed.error) receiptCancellationRequests = refreshed.data || [];
  renderReceiptCancellationRequests();
  showMessage("Request Admin को भेज दी गई है। Admin की मंजूरी तक रसीद वैध रहेगी।", "success");
}
async function reviewReceiptCancellation(button) {
  if (!canAdmin()) return showMessage("केवल Admin इस Request पर निर्णय ले सकता है।", "warn");
  const decision = button.dataset.receiptReview;
  const note = window.prompt(decision === "approve" ? "Approve करके रसीद रद्द करें? वैकल्पिक Admin Note लिखें:" : "Reject करने का कारण लिखें:");
  if (note === null) return;
  if (decision === "reject" && note.trim().length < 3) return showMessage("Reject करने का कारण लिखें।", "warn");
  if (decision === "approve" && !window.confirm("पुष्टि करें: इस रसीद को Cancel किया जाएगा और हिसाब से हटाया जाएगा। मूल रिकॉर्ड सुरक्षित रहेगा।")) return;
  setBusy(button,true,"प्रक्रिया…");
  const {data,error}=await supabase.rpc("review_receipt_cancellation",{
    p_request_id:button.dataset.requestId,p_decision:decision,p_admin_note:note.trim() || null
  });
  setBusy(button,false);
  if (error) return showMessage("Request पर कार्रवाई नहीं हुई: "+error.message,"error");
  await loadAll();
  showMessage(decision === "approve" ? "रसीद Admin द्वारा Cancel कर दी गई। रिकॉर्ड सुरक्षित है।" : "Request Reject कर दी गई। रसीद वैध रहेगी।","success");
}
document.addEventListener("click", event => {
  const requestBtn = event.target.closest(".receipt-cancel-request-btn");
  if (requestBtn) { event.preventDefault(); requestReceiptCancellation(requestBtn.dataset.paymentId); return; }
  const reviewBtn = event.target.closest("[data-receipt-review]");
  if (reviewBtn) { event.preventDefault(); reviewReceiptCancellation(reviewBtn); }
});
function localDateValue() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}
async function loadReceiptLibrary(src, test) {
  if (test()) return;
  const mirrors = [src];
  if (src.includes("/html2canvas/1.4.1/")) {
    mirrors.push("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js");
    mirrors.push("https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js");
  } else if (src.includes("/jspdf/2.5.1/")) {
    mirrors.push("https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js");
    mirrors.push("https://unpkg.com/jspdf@2.5.1/dist/jspdf.umd.min.js");
  }
  let lastError;
  for (const url of [...new Set(mirrors)]) {
    if (test()) return;
    try {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        const timer = setTimeout(() => { script.remove(); reject(new Error("PDF library load timed out")); },12000);
        script.src = url;
        script.async = true;
        script.onload = () => { clearTimeout(timer); resolve(); };
        script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error("PDF library could not load")); };
        document.head.appendChild(script);
      });
      if (test()) return;
      throw new Error("PDF library loaded but is not available");
    } catch (error) { lastError = error; }
  }
  throw new Error("PDF बनाने की लाइब्रेरी इंटरनेट से लोड नहीं हुई। इंटरनेट जाँचें और दोबारा प्रयास करें। " + (lastError?.message || ""));
}
function triggerBrowserDownload(blob, fileName, revokeAfterMs = 120000) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.setAttribute("download", fileName);
  link.style.position = "fixed";
  link.style.left = "-10000px";
  link.style.top = "0";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, revokeAfterMs);
}
async function savePdfFile(file) {
  const native = window.AJSFNativeDownload;
  if (!native) {
    triggerBrowserDownload(file,file.name,120000);
    return;
  }
  if (native.beginSave && native.appendChunk && native.finishSave) {
    const token = native.beginSave(file.name,file.type || "application/pdf");
    if (!token || token !== token.trim() || token.startsWith("फ़ाइल") || token.startsWith("Downloads") || token.startsWith("इस Android")) {
      throw new Error(token || "Android Downloads में फ़ाइल बन नहीं सकी।");
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const chunkSize = 48 * 1024; // divisible by 3, keeping every bridge call small
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
        let binary = "";
        for (let i = 0; i < chunk.length; i += 0x4000) binary += String.fromCharCode(...chunk.subarray(i, i + 0x4000));
        const result = native.appendChunk(token,btoa(binary));
        if (result !== "OK") throw new Error(result || "PDF का डेटा सेव नहीं हुआ।");
      }
      const result = native.finishSave(token);
      if (result !== "OK") throw new Error(result || "PDF Downloads में सेव नहीं हुई।");
      return;
    } catch (error) {
      try { native.cancelSave?.(token); } catch (_) {}
      throw error;
    }
  }
  if (native.saveBase64) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const result = native.saveBase64(btoa(binary),file.name,file.type || "application/pdf");
    if (result !== "OK") throw new Error(result || "Android में PDF सेव नहीं हो पाई।");
    return;
  }
  triggerBrowserDownload(file,file.name,120000);
}
function withPdfTimeout(promise, ms, message) {
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })
  ]).finally(() => clearTimeout(timer));
}
async function downloadElementPdf(element, fileName, options = {}) {
  if (!element || !element.innerHTML.trim()) throw new Error("पहले संबंधित विवरण तैयार करें।");
  await loadReceiptLibrary("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js", () => typeof window.html2canvas === "function");
  await loadReceiptLibrary("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", () => !!window.jspdf?.jsPDF);
  // Android WebView font readiness may never settle; allow export to continue with fallback fonts.
  if (document.fonts?.ready) {
    try { await withPdfTimeout(document.fonts.ready,8000,"फ़ॉन्ट लोड होने में देर हो रही है।"); }
    catch (error) { console.warn("AJSF PDF: font wait skipped",error); }
  }
  await withPdfTimeout(new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),3000,"स्क्रीन तैयार नहीं हो सकी। दोबारा प्रयास करें।");
  await Promise.all(Array.from(element.querySelectorAll("img")).map(img =>
    img.complete ? Promise.resolve() : new Promise(resolve => {
      img.addEventListener("load",resolve,{once:true});
      img.addEventListener("error",resolve,{once:true});
      setTimeout(resolve,5000);
    })
  ));
  // html2canvas measures the source element before applying clone styles.
  // Expand the two statement roots on the live DOM first so the exported canvas
  // uses the full landscape layout instead of the narrow on-screen preview width.
  const expandLandscapeRoot = ["ledgerPrintArea","statementPrintArea"].includes(element.id);
  const previousInlineStyle = expandLandscapeRoot ? element.getAttribute("style") : null;
  if (expandLandscapeRoot) {
    element.style.setProperty("width","1100px","important");
    element.style.setProperty("min-width","1100px","important");
    element.style.setProperty("max-width","1100px","important");
    element.style.setProperty("box-sizing","border-box","important");
  }
  let canvas;
  try {
    canvas = await withPdfTimeout(window.html2canvas(element, {
    scale:2, backgroundColor:"#ffffff", useCORS:true, logging:false,
    windowWidth:1180,
    onclone: clonedDoc => {
      const root = clonedDoc.getElementById(element.id);
      if (!root) return;
      root.style.cssText += ";display:block!important;width:1100px!important;max-width:none!important;min-width:1100px!important;height:auto!important;min-height:0!important;max-height:none!important;padding:30px!important;margin:0!important;box-sizing:border-box!important;background:#fff!important;color:#20352d!important;font-family:Arial,sans-serif!important;font-size:14px!important;line-height:1.35!important;overflow:visible!important;border:0!important;border-radius:0!important";
      if (element.id === "repaymentSchedulePrint") {
        // Inline !important wins over clone stylesheet rules; explicitly restore the folded two-panel grid.
        root.style.setProperty("display","grid","important");
        root.style.setProperty("grid-template-columns","minmax(0,1fr) minmax(0,1fr)","important");
        root.style.setProperty("grid-template-rows","740px","important");
        root.style.setProperty("align-items","stretch","important");
        root.style.setProperty("width","1100px","important");
        root.style.setProperty("min-width","1100px","important");
        root.style.setProperty("max-width","1100px","important");
        root.style.setProperty("height","740px","important");
        root.style.setProperty("min-height","740px","important");
        root.style.setProperty("max-height","740px","important");
        root.style.setProperty("padding","18px","important");
        root.style.setProperty("overflow","hidden","important");
        root.style.setProperty("border","2px solid #244b3c","important");
      }
      const style = clonedDoc.createElement("style");
      style.textContent = `
        #ledgerPrintArea,#statementPrintArea{width:1100px!important;min-width:1100px!important;max-width:1100px!important;min-height:770px!important;height:auto!important;box-sizing:border-box!important;padding:18px!important;margin:0!important;display:flex!important;flex-direction:column!important;background:#fff!important}
        #ledgerPrintArea .ledger-print-brand,#statementPrintArea .statement-brand{display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:22px!important;padding:0 0 14px!important;margin:0 0 14px!important;border-bottom:4px solid #174b3c!important}
        #ledgerPrintArea .ledger-print-brand img,#statementPrintArea .statement-brand img{width:88px!important;height:88px!important;min-width:88px!important;max-width:88px!important;object-fit:contain!important;flex:0 0 88px!important}
        #ledgerPrintArea .ledger-print-brand h2,#statementPrintArea .statement-brand h1{font-size:27px!important;line-height:1.2!important;margin:0 0 5px!important;color:#174b3c!important}
        #ledgerPrintArea .ledger-print-brand p,#statementPrintArea .statement-brand p{font-size:13px!important;margin:3px 0!important;letter-spacing:1px!important}
        #ledgerPrintArea .ledger-print-brand strong{font-size:18px!important}
        #ledgerPrintArea .ledger-print-customer,#ledgerPrintArea .ledger-print-totals{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:14px!important;padding:14px!important;margin:12px 0!important;background:#f1f6f3!important}
        #ledgerPrintArea .ledger-print-customer span,#ledgerPrintArea .ledger-print-totals span{display:flex!important;flex-direction:column!important;gap:5px!important;min-width:0!important;padding:7px!important}
        #ledgerPrintArea small,#statementPrintArea small{display:block!important;font-size:12px!important;color:#65776e!important;margin-bottom:4px!important}
        #ledgerPrintArea b,#statementPrintArea b{font-size:15px!important;overflow-wrap:anywhere!important}
        #statementPrintArea .statement-title{text-align:center!important;font-size:22px!important;margin:16px 0!important;color:#174b3c!important}
        #statementPrintArea .statement-customer{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr))!important;gap:12px!important;padding:14px!important;margin:12px 0!important;background:#f7f9f7!important}
        #statementPrintArea .statement-totals{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:14px!important;padding:18px!important;margin:12px 0!important;background:#eaf3ee!important}
        #ledgerPrintArea h3,#statementPrintArea h3{font-size:18px!important;margin:18px 0 8px!important;color:#174b3c!important}
        #ledgerPrintArea table,#statementPrintArea table{width:100%!important;table-layout:fixed!important;border-collapse:collapse!important;font-size:12px!important;margin:10px 0 16px!important}
        #ledgerPrintArea th,#ledgerPrintArea td,#statementPrintArea th,#statementPrintArea td{border:1px solid #cbd8d0!important;padding:9px 8px!important;text-align:left!important;vertical-align:middle!important;white-space:normal!important;overflow-wrap:anywhere!important}
        #ledgerPrintArea th,#statementPrintArea th{background:#eaf3ee!important;color:#174b3c!important;font-weight:700!important}
        #ledgerPrintArea .ledger-generated,#statementPrintArea .statement-generated{margin-top:auto!important;padding-top:14px!important;text-align:right!important;font-size:11px!important}
        #statementPrintArea .statement-note{font-size:10px!important;line-height:1.35!important;margin:8px 0 0!important;color:#65776e!important}
        /* Download-only statement styling mirrors the proven browser Print layout. */
        #statementPrintArea .statement-brand{justify-content:center!important;gap:38px!important;padding:0 0 12px!important;margin:0 0 10px!important;border-bottom:3px solid #174b3c!important}
        #statementPrintArea .statement-brand img{width:64px!important;height:64px!important;min-width:64px!important;max-width:64px!important;flex:0 0 64px!important}
        #statementPrintArea .statement-brand h1{font-size:19px!important;line-height:1.15!important;margin:0!important}
        #statementPrintArea .statement-brand p{font-size:11px!important;margin:3px 0!important;letter-spacing:1px!important}
        #statementPrintArea .statement-title{font-size:16px!important;margin:10px 0!important}
        #statementPrintArea .statement-customer{grid-template-columns:repeat(5,minmax(0,1fr))!important;gap:8px!important;padding:9px 0!important;margin:0 0 8px!important}
        #statementPrintArea .statement-totals{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important;padding:10px!important;margin:0 0 8px!important}
        #statementPrintArea small{font-size:10px!important;margin-bottom:2px!important}
        #statementPrintArea b{font-size:11px!important}
        #statementPrintArea h3{font-size:13px!important;margin:10px 0 5px!important}
        #statementPrintArea table{font-size:10px!important;margin:4px 0 7px!important}
        #statementPrintArea th,#statementPrintArea td{padding:5px!important;line-height:1.2!important}
        #statementPrintArea .statement-generated{font-size:9px!important;margin-top:8px!important;padding-top:4px!important}
        #statementPrintArea .statement-note{font-size:8px!important;line-height:1.25!important;margin-top:6px!important}
        #ledgerPrintArea .ledger-print-brand{justify-content:center!important;gap:30px!important;padding:0 0 10px!important;margin:0 0 10px!important;border-bottom:3px solid #174b3c!important}
        #ledgerPrintArea .ledger-print-brand img{width:64px!important;height:64px!important;min-width:64px!important;max-width:64px!important;flex:0 0 64px!important}
        #ledgerPrintArea .ledger-print-brand h2{font-size:19px!important;line-height:1.15!important;margin:0!important}
        #ledgerPrintArea .ledger-print-brand p{font-size:11px!important;margin:3px 0!important}
        #ledgerPrintArea .ledger-print-customer,#ledgerPrintArea .ledger-print-totals{gap:8px!important;padding:9px!important;margin:7px 0!important}
        #ledgerPrintArea small{font-size:10px!important;margin-bottom:2px!important}
        #ledgerPrintArea b{font-size:11px!important}
        #ledgerPrintArea h3{font-size:13px!important;margin:10px 0 5px!important}
        #ledgerPrintArea table{font-size:10px!important;margin:4px 0 7px!important}
        #ledgerPrintArea th,#ledgerPrintArea td{padding:5px!important;line-height:1.2!important}
        #ledgerPrintArea .ledger-generated{font-size:9px!important;margin-top:8px!important}
        #ledgerPrintArea h3,#statementPrintArea h3{margin:12px 0 6px!important}
        #ledgerPrintArea table,#statementPrintArea table{margin:6px 0 10px!important}
        #ledgerPrintArea th,#ledgerPrintArea td,#statementPrintArea th,#statementPrintArea td{padding:10px 9px!important;line-height:1.25!important}
        /* Download-only: reproduce the proven Print layouts for both customer PDFs. */
        #statementPrintArea{width:1065px!important;min-width:1065px!important;max-width:1065px!important;min-height:0!important;padding:0!important;margin:0!important;display:block!important}
        #statementPrintArea .statement-brand{display:flex!important;align-items:center!important;justify-content:center!important;gap:10px!important;border-bottom:2px solid #123f35!important;padding-bottom:7px!important;margin:0!important}
        #statementPrintArea .statement-brand img{width:17mm!important;height:17mm!important;max-width:17mm!important;max-height:17mm!important;min-width:17mm!important;min-height:17mm!important;flex:0 0 17mm!important}
        #statementPrintArea .statement-brand h1{font-size:14pt!important;margin:0!important}
        #statementPrintArea .statement-brand p{font-size:8pt!important;margin:2px 0!important}
        #statementPrintArea .statement-title{text-align:center!important;font-size:12pt!important;margin:8px 0!important}
        #statementPrintArea .statement-customer{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr))!important;gap:7px!important;padding:7px 0!important;margin:0!important;background:transparent!important}
        #statementPrintArea .statement-totals{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important;padding:8px!important;margin:0!important;background:#edf5f0!important}
        #statementPrintArea .statement-customer small,#statementPrintArea .statement-totals small{display:block!important;font-size:7pt!important;margin-bottom:2px!important}
        #statementPrintArea .statement-customer b,#statementPrintArea .statement-totals b{font-size:8pt!important}
        #statementPrintArea h3{font-size:9pt!important;margin:9px 0 4px!important}
        #statementPrintArea table{width:100%!important;border-collapse:collapse!important;font-size:7.5pt!important;margin:4px 0 8px!important;table-layout:auto!important}
        #statementPrintArea th,#statementPrintArea td{border:1px solid #cbd8d0!important;padding:4px!important;text-align:left!important;white-space:normal!important;overflow-wrap:normal!important}
        #statementPrintArea .statement-generated{text-align:right!important;font-size:7pt!important;margin-top:8px!important;padding:0!important}
        #statementPrintArea .statement-note{font-size:6.5pt!important;margin-top:6px!important;line-height:normal!important}
        #ledgerPrintArea{width:1065px!important;min-width:1065px!important;max-width:1065px!important;min-height:0!important;padding:0!important;margin:0!important;display:block!important}
        #ledgerPrintArea .ledger-print-brand{display:flex!important;align-items:center!important;justify-content:center!important;gap:12px!important;border-bottom:2px solid #123f35!important;padding-bottom:8px!important;margin:0!important;text-align:left!important}
        #ledgerPrintArea .ledger-print-brand img{display:block!important;width:18mm!important;height:18mm!important;max-width:18mm!important;max-height:18mm!important;min-width:18mm!important;min-height:18mm!important;flex:0 0 18mm!important;object-fit:contain!important}
        #ledgerPrintArea .ledger-print-brand h2{font-size:15pt!important;margin:0!important;color:#123f35!important}
        #ledgerPrintArea .ledger-print-brand p{font-size:8pt!important;margin:2px 0 5px!important}
        #ledgerPrintArea .ledger-print-brand strong{font-size:10pt!important}
        #ledgerPrintArea .ledger-print-customer{display:grid!important;grid-template-columns:repeat(4,1fr)!important;gap:8px!important;padding:9px 0!important;margin:0!important;background:transparent!important}
        #ledgerPrintArea .ledger-print-totals{display:grid!important;grid-template-columns:repeat(4,1fr)!important;gap:8px!important;padding:9px!important;margin:0!important;background:#edf5f0!important}
        #ledgerPrintArea .ledger-print-customer small,#ledgerPrintArea .ledger-print-totals small{display:block!important;font-size:8pt!important;margin-bottom:2px!important}
        #ledgerPrintArea .ledger-print-customer b,#ledgerPrintArea .ledger-print-totals b{font-size:9pt!important}
        #ledgerPrintArea h3{font-size:10pt!important;margin:10px 0 4px!important;color:#123f35!important}
        #ledgerPrintArea table{width:100%!important;border-collapse:collapse!important;font-size:8pt!important;margin:5px 0 9px!important;table-layout:auto!important}
        #ledgerPrintArea th,#ledgerPrintArea td{border:1px solid #cbd8d0!important;padding:5px!important;text-align:left!important;white-space:normal!important;overflow-wrap:normal!important}
        #ledgerPrintArea th{background:#edf5f0!important}
        #ledgerPrintArea .ledger-generated{text-align:right!important;font-size:8pt!important;margin-top:8px!important;padding:0!important}
        #repaymentSchedulePrint{display:block!important;width:1100px!important;height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;border:2px solid #244b3c!important}
        #repaymentSchedulePrint .schedule-brand-center{display:flex!important;align-items:center!important;justify-content:center!important;padding:12px!important}
        #repaymentSchedulePrint .schedule-brand img{width:76px!important;height:76px!important;max-width:76px!important;max-height:76px!important}
        #repaymentSchedulePrint .schedule-left,#repaymentSchedulePrint .schedule-right{display:block!important;width:100%!important;min-width:0!important;padding:14px!important;border:0!important}
        #repaymentSchedulePrint .schedule-left table{width:100%!important;table-layout:fixed!important;font-size:11px!important}#repaymentSchedulePrint .schedule-right{border-top:3px solid #174b3c!important;margin-top:18px!important}#repaymentSchedulePrint .schedule-left th,#repaymentSchedulePrint .schedule-left td{padding:7px!important;line-height:1.25!important}
        #repaymentSchedulePrint .schedule-left th,#repaymentSchedulePrint .schedule-left td{padding:7px!important;line-height:1.25!important}
        #repaymentSchedulePrint .schedule-summary{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}
        #repaymentSchedulePrint .customer-detail{padding:5px!important}
        #repaymentSchedulePrint .customer-detail b{font-size:11px!important}
#repaymentSchedulePrint{display:block!important;width:1100px!important;height:auto!important;min-height:0!important;max-height:none!important;padding:24px!important;overflow:visible!important;border:2px solid #244b3c!important}
        #repaymentSchedulePrint .passbook-top{display:grid!important;grid-template-columns:42% 58%!important;gap:12px!important;align-items:center!important;border-bottom:2px solid #174b3c!important;padding-bottom:10px!important}
        #repaymentSchedulePrint .passbook-brand{display:flex!important;align-items:center!important;gap:12px!important;min-width:0!important}
        #repaymentSchedulePrint .passbook-brand img{width:72px!important;height:72px!important;object-fit:contain!important;flex:0 0 72px!important}
        #repaymentSchedulePrint .passbook-brand h1{font-size:22px!important;line-height:1.1!important;margin:0!important;color:#174b3c!important}
        #repaymentSchedulePrint .passbook-brand p{font-size:11px!important;font-weight:700!important;letter-spacing:.5px!important;margin:4px 0!important}
        #repaymentSchedulePrint .passbook-brand strong{font-size:12px!important}
        #repaymentSchedulePrint .passbook-customer{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:6px 10px!important}
        #repaymentSchedulePrint .passbook-customer div{border-bottom:1px solid #d4dfd8!important;padding:4px!important;min-width:0!important}
        #repaymentSchedulePrint .passbook-customer small,#repaymentSchedulePrint .passbook-summary small{display:block!important;font-size:10px!important;color:#64776d!important;margin-bottom:2px!important}
        #repaymentSchedulePrint .passbook-customer b,#repaymentSchedulePrint .passbook-summary b{font-size:12px!important;overflow-wrap:anywhere!important}
        #repaymentSchedulePrint .passbook-summary{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr))!important;gap:6px!important;margin:12px 0!important;padding:9px!important;background:#edf5f0!important}
        #repaymentSchedulePrint .passbook-summary span{padding:0 5px!important;border-right:1px solid #cfddd4!important}
        #repaymentSchedulePrint .passbook-table-title{font-size:15px!important;color:#174b3c!important;margin:8px 0!important}
        #repaymentSchedulePrint .passbook-table{width:100%!important;border-collapse:collapse!important;table-layout:fixed!important;font-size:11px!important}
        #repaymentSchedulePrint .passbook-table th{background:#e8f1ec!important;color:#174b3c!important;font-weight:700!important}
        #repaymentSchedulePrint .passbook-table th,#repaymentSchedulePrint .passbook-table td{border:1px solid #b9c9bf!important;padding:5px 6px!important;height:22px!important;text-align:left!important;vertical-align:middle!important;white-space:normal!important}
        #repaymentSchedulePrint .passbook-table .schedule-status{font-size:10px!important;font-weight:700!important}
        #repaymentSchedulePrint .passbook-footer{display:grid!important;grid-template-columns:1fr 1fr 1.3fr!important;gap:25px!important;align-items:end!important;margin-top:16px!important}
        #repaymentSchedulePrint .passbook-footer div:not(.passbook-generated) span{display:block!important;height:30px!important;border-bottom:1px solid #52665c!important}
        #repaymentSchedulePrint .passbook-footer small{font-size:10px!important;color:#52665c!important}
        #repaymentSchedulePrint .passbook-generated{text-align:right!important;font-size:9px!important;color:#65776e!important}
#repaymentSchedulePrint.repayment-fold-sheet{position:relative!important;display:grid!important;grid-template-columns:1fr 1fr!important;grid-template-rows:1fr!important;width:1100px!important;height:740px!important;min-height:740px!important;max-height:740px!important;box-sizing:border-box!important;border:2px solid #244b3c!important;background:#fff!important}
        #repaymentSchedulePrint .repayment-left{grid-column:1!important;grid-row:1!important;padding:18px 24px 18px 14px!important;box-sizing:border-box!important;min-width:0!important}
        #repaymentSchedulePrint .repayment-right{grid-column:2!important;grid-row:1!important;padding:38px 25px 20px 42px!important;box-sizing:border-box!important;min-width:0!important;border-left:2px dashed #71877b!important}
        #repaymentSchedulePrint .repayment-left h2{font-size:19px!important;color:#174b3c!important;text-align:center!important;margin:0 0 14px!important;padding-bottom:9px!important;border-bottom:2px solid #174b3c!important}
        #repaymentSchedulePrint .repayment-table{width:100%!important;border-collapse:collapse!important;table-layout:fixed!important;font-size:13px!important}
        #repaymentSchedulePrint .repayment-table th{background:#e8f1ec!important;color:#174b3c!important;font-weight:700!important}
        #repaymentSchedulePrint .repayment-table th,#repaymentSchedulePrint .repayment-table td{border:1px solid #b9c9bf!important;padding:5px 6px!important;height:27px!important;text-align:center!important;vertical-align:middle!important}
        #repaymentSchedulePrint .repayment-table td.repayment-sign-cell{height:27px!important}
        #repaymentSchedulePrint .repayment-brand{display:flex!important;align-items:center!important;gap:18px!important;padding-bottom:18px!important;border-bottom:3px solid #174b3c!important}
        #repaymentSchedulePrint .repayment-brand img{width:92px!important;height:92px!important;object-fit:contain!important;flex:0 0 92px!important}
        #repaymentSchedulePrint .repayment-brand h1{font-size:24px!important;line-height:1.15!important;color:#174b3c!important;margin:0!important}
        #repaymentSchedulePrint .repayment-brand p{font-size:13px!important;font-weight:700!important;letter-spacing:.6px!important;color:#60756b!important;margin:8px 0 0!important}
        #repaymentSchedulePrint .repayment-customer-title{font-size:18px!important;color:#174b3c!important;margin:28px 0 12px!important}
        #repaymentSchedulePrint .repayment-customer{display:grid!important;grid-template-columns:1fr 1fr!important;gap:16px 20px!important}
        #repaymentSchedulePrint .repayment-customer div{min-height:42px!important;padding:4px 0!important;border-bottom:1px solid #d4dfd8!important}
        #repaymentSchedulePrint .repayment-customer small{display:block!important;font-size:12px!important;color:#65776e!important;margin-bottom:5px!important}
        #repaymentSchedulePrint .repayment-customer b{font-size:15px!important;overflow-wrap:anywhere!important}
        #repaymentSchedulePrint .repayment-right-footer{margin-top:36px!important;display:grid!important;grid-template-columns:1fr 1fr!important;gap:8px 22px!important;font-size:12px!important;color:#52665c!important}
        #repaymentSchedulePrint .repayment-right-footer span{height:45px!important;border-bottom:1px solid #52665c!important}
        #repaymentSchedulePrint .repayment-fold-mark{position:absolute!important;left:50%!important;top:0!important;bottom:0!important;border-left:2px dashed #82958b!important;font-size:0!important}
#repaymentSchedulePrint.repayment-fold-sheet{display:grid!important;grid-template-columns:1fr 1fr!important;grid-template-rows:1fr!important;align-items:stretch!important;width:1100px!important;height:740px!important;min-height:740px!important;max-height:740px!important;padding:18px!important;box-sizing:border-box!important;position:relative!important;overflow:hidden!important;border:2px solid #244b3c!important;background:#fff!important}
        #repaymentSchedulePrint .repayment-left{display:block!important;grid-column:1!important;grid-row:1!important;width:auto!important;height:100%!important;padding:10px 18px 10px 6px!important;box-sizing:border-box!important;min-width:0!important}
        #repaymentSchedulePrint .repayment-right{display:block!important;grid-column:2!important;grid-row:1!important;width:auto!important;height:100%!important;padding:30px 12px 12px 30px!important;box-sizing:border-box!important;min-width:0!important;border-left:2px dashed #71877b!important}
        #repaymentSchedulePrint .repayment-left h2{font-size:17px!important;color:#174b3c!important;text-align:center!important;margin:0 0 10px!important;padding-bottom:7px!important;border-bottom:2px solid #174b3c!important}
        #repaymentSchedulePrint .repayment-table{display:table!important;width:100%!important;border-collapse:collapse!important;table-layout:fixed!important;font-size:11px!important}
        #repaymentSchedulePrint .repayment-table thead{display:table-header-group!important}
        #repaymentSchedulePrint .repayment-table tbody{display:table-row-group!important}
        #repaymentSchedulePrint .repayment-table tr{display:table-row!important;height:24px!important}
        #repaymentSchedulePrint .repayment-table th,#repaymentSchedulePrint .repayment-table td{display:table-cell!important;border:1px solid #b9c9bf!important;padding:3px 4px!important;height:24px!important;line-height:1.1!important;text-align:center!important;vertical-align:middle!important;white-space:normal!important}
        #repaymentSchedulePrint .repayment-table th{background:#e8f1ec!important;color:#174b3c!important;font-weight:700!important}
        #repaymentSchedulePrint .repayment-table td.repayment-sign-cell{height:24px!important}
        #repaymentSchedulePrint .repayment-brand{display:flex!important;align-items:center!important;gap:14px!important;padding:0 0 14px!important;border-bottom:3px solid #174b3c!important}
        #repaymentSchedulePrint .repayment-brand{display:flex!important;align-items:center!important;gap:10px!important;min-width:0!important;overflow:hidden!important}
        #repaymentSchedulePrint .repayment-brand img{display:block!important;width:68px!important;height:68px!important;min-width:68px!important;min-height:68px!important;max-width:68px!important;max-height:68px!important;object-fit:contain!important;object-position:center!important;flex:0 0 68px!important;margin:0!important;padding:0!important}
        #repaymentSchedulePrint .repayment-brand>div{min-width:0!important;flex:1 1 auto!important}
        #repaymentSchedulePrint .repayment-brand h1{font-size:17px!important;line-height:1.15!important;overflow-wrap:anywhere!important}
        #repaymentSchedulePrint .repayment-brand p{font-size:10px!important;line-height:1.2!important;letter-spacing:.25px!important}
        #repaymentSchedulePrint .repayment-brand h1{font-size:20px!important;line-height:1.15!important;color:#174b3c!important;margin:0!important}
        #repaymentSchedulePrint .repayment-brand p{font-size:11px!important;font-weight:700!important;letter-spacing:.5px!important;color:#60756b!important;margin:6px 0 0!important}
        #repaymentSchedulePrint .repayment-customer-title{font-size:16px!important;color:#174b3c!important;margin:22px 0 10px!important}
        #repaymentSchedulePrint .repayment-customer{display:grid!important;grid-template-columns:1fr 1fr!important;gap:12px 14px!important}
        #repaymentSchedulePrint .repayment-customer div{display:block!important;min-height:38px!important;padding:3px 0!important;border-bottom:1px solid #d4dfd8!important;min-width:0!important}
        #repaymentSchedulePrint .repayment-customer small{display:block!important;font-size:10px!important;color:#65776e!important;margin-bottom:4px!important}
        #repaymentSchedulePrint .repayment-customer b{display:block!important;font-size:12px!important;overflow-wrap:anywhere!important}
        #repaymentSchedulePrint .repayment-right-footer{margin-top:28px!important;display:grid!important;grid-template-columns:1fr 1fr!important;gap:7px 14px!important;font-size:10px!important;color:#52665c!important}
        #repaymentSchedulePrint .repayment-right-footer span{display:block!important;height:34px!important;border-bottom:1px solid #52665c!important}
        #repaymentSchedulePrint .repayment-fold-mark{display:block!important;position:absolute!important;left:50%!important;top:0!important;bottom:0!important;border-left:2px dashed #82958b!important;font-size:0!important;z-index:2!important}
        .tablewrap{overflow:visible!important}
      `;
      clonedDoc.head.appendChild(style);
    }
    }),45000,"PDF पेज की इमेज 45 सेकंड में तैयार नहीं हुई। पेज छोटा करके दोबारा प्रयास करें।");
  } finally {
    if (expandLandscapeRoot) {
      if (previousInlineStyle === null) element.removeAttribute("style");
      else element.setAttribute("style",previousInlineStyle);
    }
  }
  if (!canvas || !canvas.width || !canvas.height) throw new Error("PDF पेज तैयार नहीं हुआ। Schedule को दोबारा खोलकर प्रयास करें।");
  const {jsPDF} = window.jspdf;
  const pdf = new jsPDF({orientation:options.orientation || "landscape",unit:"mm",format:"a4",compress:true});
  const pageW = options.orientation === "portrait" ? 210 : 297, pageH = options.orientation === "portrait" ? 297 : 210, margin = Number.isFinite(options.pageMarginMm) ? options.pageMarginMm : 7, usableW = pageW - margin*2, usableH = pageH - margin*2;
  if (options.fitWidthMultiPage) {
    // Keep ledger and statement at full A4-landscape width; continue vertically
    // instead of shrinking a long report to fit a single mostly-empty page.
    const scale = usableW / canvas.width;
    const sliceHeight = Math.max(1, Math.floor(usableH / scale));
    let y = 0, page = 0;
    while (y < canvas.height) {
      const h = Math.min(sliceHeight, canvas.height - y);
      const slice = document.createElement("canvas");
      slice.width = canvas.width; slice.height = h;
      slice.getContext("2d").drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      if (page > 0) pdf.addPage("a4", "landscape");
      pdf.addImage(slice.toDataURL("image/jpeg", 0.94), "JPEG", margin, margin, usableW, h * scale, undefined, "FAST");
      y += h; page++;
    }
  } else if (options.fitOnePage) {
    const ratio = Math.min(usableW/canvas.width,usableH/canvas.height);
    const w = canvas.width*ratio, h = canvas.height*ratio;
    pdf.addImage(canvas.toDataURL("image/jpeg",0.94),"JPEG",(pageW-w)/2,(pageH-h)/2,w,h,undefined,"FAST");
  } else {
    const sliceHeight = options.targetPages ? Math.ceil(canvas.height / options.targetPages) : Math.floor(canvas.width * usableH / usableW);
    let y = 0, page = 0;
    while (y < canvas.height) {
      const h = Math.min(sliceHeight,canvas.height-y);
      const slice = document.createElement("canvas");
      slice.width = canvas.width; slice.height = h;
      slice.getContext("2d").drawImage(canvas,0,y,canvas.width,h,0,0,canvas.width,h);
      if (page > 0) pdf.addPage("a4","landscape");
      const renderedH = h * usableW / canvas.width;
      if (renderedH > usableH) { const scale = usableH / renderedH; pdf.addImage(slice.toDataURL("image/jpeg",0.94),"JPEG",margin,margin,usableW*scale,usableH,undefined,"FAST"); }
      else pdf.addImage(slice.toDataURL("image/jpeg",0.94),"JPEG",margin,margin,usableW,renderedH,undefined,"FAST");
      y += h; page++;
    }
  }
  const blob = pdf.output("blob");
  if (!blob || blob.size < 100) throw new Error("PDF खाली बनी है। कृपया दोबारा प्रयास करें।");
  const file = new File([blob],fileName,{type:"application/pdf"});
  await withPdfTimeout(savePdfFile(file),90000,"PDF Android Downloads में सेव होने में 90 सेकंड से अधिक लगे। दोबारा प्रयास करें।");
}
async function handlePreparedDocumentPdf(buttonId, prepare, elementId, fileName, successMessage, options = {}) {
  const button = $(buttonId);
  setBusy(button,true,"PDF तैयार हो रही है…");
  try {
    prepare();
    await withPdfTimeout(new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),3000,"रिपोर्ट स्क्रीन तैयार नहीं हो सकी।");
    const area = $(elementId);
    if (!area || !area.innerHTML.trim()) throw new Error("रिपोर्ट खाली है। कृपया ग्राहक/लोन चुनकर दोबारा प्रयास करें।");
    await downloadElementPdf(area,fileName,options);
    showDownloadToast(fileName,successMessage);
  } catch(error) {
    showMessage("PDF डाउनलोड नहीं हो पाई: "+(error?.message || String(error)),"warn");
    console.error("AJSF document PDF export failed:",fileName,error);
  } finally {
    setBusy(button,false);
  }
}
async function handleDocumentPdf(buttonId, elementId, fileName, successMessage, options = {}) {
  const button = $(buttonId);
  setBusy(button,true,"PDF तैयार हो रही है…");
  try {
    await downloadElementPdf($(elementId),fileName,options);
    showDownloadToast(fileName,successMessage);
  } catch(error) {
    showMessage("PDF डाउनलोड नहीं हो पाई: "+(error?.message || String(error)),"warn");
  } finally { setBusy(button,false); }
}

async function createReceiptPdf() {
  const area = $("receiptContent");
  if (!lastReceipt || !area || !area.innerHTML.trim()) throw new Error("पहले भुगतान सेव करें।");
  await loadReceiptLibrary("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js", () => typeof window.html2canvas === "function");
  await loadReceiptLibrary("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", () => !!window.jspdf?.jsPDF);
  if (document.fonts?.ready) {
    try { await withPdfTimeout(document.fonts.ready,5000,"फ़ॉन्ट लोड होने में देर हो रही है।"); }
    catch (error) { console.warn("AJSF receipt PDF: font wait skipped",error); }
  }
  await Promise.all(Array.from(area.querySelectorAll("img")).map(img => img.complete
    ? Promise.resolve()
    : new Promise(resolve => {
        img.addEventListener("load",resolve,{once:true});
        img.addEventListener("error",resolve,{once:true});
        setTimeout(resolve,4000);
      })
  ));
  await withPdfTimeout(new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),3000,"रसीद स्क्रीन तैयार नहीं हो सकी।");
  const canvas = await withPdfTimeout(window.html2canvas(area, {
    scale:2,backgroundColor:"#ffffff",useCORS:true,allowTaint:false,logging:false,
    imageTimeout:8000,windowWidth:Math.max(document.documentElement.clientWidth,area.scrollWidth)
  }),30000,"रसीद की PDF इमेज 30 सेकंड में तैयार नहीं हुई।");
  if (!canvas?.width || !canvas?.height) throw new Error("रसीद की PDF इमेज तैयार नहीं हुई।");
  const {jsPDF} = window.jspdf;
  const pdf = new jsPDF({orientation:"portrait",unit:"mm",format:"a5",compress:true});
  const margin = 6, pageW = 148, pageH = 210, usableW = pageW-margin*2, usableH = pageH-margin*2;
  const ratio = Math.min(usableW/canvas.width,usableH/canvas.height);
  const width = canvas.width*ratio, height = canvas.height*ratio;
  pdf.addImage(canvas.toDataURL("image/jpeg",0.94),"JPEG",(pageW-width)/2,(pageH-height)/2,width,height,undefined,"FAST");
  const blob = pdf.output("blob");
  if (!blob || blob.size < 100) throw new Error("रसीद की PDF खाली बनी है।");
  const receiptNo = (lastReceipt.payment.id || lastReceipt.payment.client_tx_id || "receipt").slice(0,8).toUpperCase();
  return new File([blob],"AJSF-Receipt-"+receiptNo+".pdf",{type:"application/pdf"});
}
async function downloadReceiptPdf() {
  const button = $("downloadReceiptPdfBtn");
  setBusy(button,true,"PDF तैयार हो रही है…");
  try {
    const file = await createReceiptPdf();
    await savePdfFile(file);
    showDownloadToast(file.name,"रसीद PDF सफलतापूर्वक डाउनलोड हो गई है।");
  } catch(error) {
    showMessage("PDF डाउनलोड नहीं हो पाई: " + (error?.message || String(error)),"warn");
  } finally {
    setBusy(button,false);
  }
}
function printReceipt() {
  if (!lastReceipt) return showMessage("पहले भुगतान सेव करें।", "warn");
  const area = $("receiptContent");
  if (!area || !area.innerHTML.trim()) return showMessage("पहले Payment Receipt तैयार होने दें।","warn");
  openAjsfPrint("AJSF Payment Receipt", area.innerHTML, `
    @page{size:A5 portrait;margin:6mm}
    body{padding:0;font-size:8pt;line-height:1.2}
    .receipt{width:100%;max-width:none;margin:0;padding:3mm;border:1px solid #9aa9a0;border-radius:0}
    .receipt-brand{display:flex;align-items:center;gap:2mm;border-bottom:1px solid #123f35;padding-bottom:1.5mm}
    .receipt-brand img.receipt-logo{display:block!important;width:12mm!important;height:12mm!important;min-width:12mm!important;min-height:12mm!important;max-width:12mm!important;max-height:12mm!important;flex:0 0 12mm!important;object-fit:contain!important}
    .receipt-brand h2{font-size:10pt;margin:0}.receipt-brand p{font-size:6pt;letter-spacing:.3px;margin:1px 0}
    .receipt-title{text-align:center;font-size:9pt;font-weight:800;margin:2mm 0;color:#123f35}
    .receipt-meta{display:flex;justify-content:space-between;gap:2mm;font-size:7pt;margin-bottom:2mm;padding-bottom:1.5mm;border-bottom:1px solid #dce5df}
    .receipt-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.5mm 3mm;border-top:0;border-bottom:1px solid #dce5df;padding:1.5mm 0}
    .receipt-grid div{display:grid;gap:.3mm}.receipt-grid small{font-size:6pt;color:#60756b}.receipt-grid b{font-size:7pt;overflow-wrap:anywhere}
    .receipt-amount{display:grid;grid-template-columns:1fr auto;align-items:center;gap:1mm 3mm;margin:2mm 0;padding:1.5mm 2mm;background:#edf5f0}
    .receipt-amount small{font-size:7pt}.receipt-amount strong{font-size:13pt;color:#123f35}.receipt-amount-words{grid-column:1/-1;font-size:6.5pt;line-height:1.35;overflow-wrap:anywhere}.receipt-amount-words b{color:#23483c}
    .receipt-remarks{font-size:7pt;margin:1mm 0}
    .receipt-footer{display:flex;justify-content:space-between;gap:8mm;margin:6mm 0 2mm;font-size:6pt}
    .receipt-footer span{border-top:1px solid #687a72;padding-top:1mm;min-width:30mm;text-align:center}
    .receipt-note{text-align:center;font-size:5.5pt;color:#68756b;margin-top:1mm}
  `);
}


let dayDemandReport=null;
function dateOnlyLocal(value){if(!value)return "";const d=new Date(value);if(Number.isNaN(d.getTime()))return "";return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
function loadDayDemandReport(){
 if(!canAdmin())return;
 const dateInput=$("demandReportDate"),daySelect=$("demandReportDay"),collectorSelect=$("demandReportCollector");
 if(!dateInput.value)dateInput.value=localDateValue();
 const date=dateInput.value,[yy,mm,dd]=date.split("-").map(Number),selectedDate=new Date(yy,mm-1,dd);
 selectedDate.setHours(0,0,0,0);
 const weekday=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][selectedDate.getDay()];
 if(!daySelect.value)daySelect.value=weekday;
 const selectedDay=daySelect.value,collectorId=collectorSelect.value,customerById=new Map(customers.map(c=>[c.id,c]));
 const eligibleLoans=loans.filter(l=>{const c=customerById.get(l.customer_id);return c&&c.is_active!==false&&c.customer_status!=="INACTIVE"&&l.status==="active"&&!l.is_archived&&(!selectedDay||c.collection_day===selectedDay)&&(!collectorId||c.assigned_collector===collectorId);});
 const collectedRows=[],pendingRows=[],rupee=n=>Math.round(Number(n||0)*100)/100;
 for(const loan of eligibleLoans){
  const customer=customerById.get(loan.customer_id),count=Math.max(0,Math.min(600,Number(loan.total_emis_required||0)));
  for(let emi=1;emi<=count;emi++){
   const due=advanceDueDate(loan,customer,emi);if(!due)continue;due.setHours(0,0,0,0);
   const dueKey=localISODate(due);if(dueKey>date)break;if(dueKey!==date)continue;
   const nextDue=advanceDueDate(loan,customer,emi+1);
   const ledgerRows=advanceLedger.filter(x=>x.loan_id===loan.id&&Number(x.applied_week_no)===emi&&["cash_applied","advance_adjusted"].includes(x.entry_type));
   const ledgerPaid=ledgerRows.reduce((sum,x)=>sum+Number(x.amount||0),0);
   const advanceApplied=ledgerRows.filter(x=>x.entry_type==="advance_adjusted").reduce((sum,x)=>sum+Number(x.amount||0),0);
   const marker=advanceMarkerAmount(loan,emi);let paid=marker+ledgerPaid;
   if(!ledgerRows.length&&!marker){
    const startTime=due.getTime(),endTime=nextDue?nextDue.getTime():Infinity;
    paid+=payments.filter(p=>p.loan_id===loan.id&&!p.is_reversal&&!p.offline_pending).filter(p=>{const t=new Date(p.paid_at||p.created_at||"").getTime();return Number.isFinite(t)&&t>=startTime&&t<endTime;}).reduce((sum,p)=>sum+Number(p.amount||0),0);
   }
   const emiAmount=Number(ledgerRows.find(x=>Number(x.emi_amount_at_allocation)>0)?.emi_amount_at_allocation||loan.emi_amount||0);
   const received=rupee(Math.min(emiAmount,Math.max(0,paid))),remaining=rupee(Math.max(0,emiAmount-received));
   const status=remaining>0.009?(received>0?"PART PAYMENT":"NOT COLLECTED"):(advanceApplied>=emiAmount-0.009?"ADVANCE ADJUSTED":advanceApplied>0?"ADVANCE + PAYMENT":"FULLY COLLECTED");
   const row={customer,loan,emi,dueDate:dueKey,demand:emiAmount,received,remaining,status,advanceApplied:rupee(advanceApplied)};
   if(remaining<=0.009)collectedRows.push(row);else pendingRows.push(row);
  }
 }
 const previousOdRows=[];
 for(const loan of eligibleLoans){
  const customer=customerById.get(loan.customer_id),count=Math.max(0,Math.min(600,Number(loan.total_emis_required||0)));
  for(let emi=1;emi<=count;emi++){
   const due=advanceDueDate(loan,customer,emi);if(!due)continue;due.setHours(0,0,0,0);
   const dueKey=localISODate(due);if(dueKey>=date)break;
   const nextDue=advanceDueDate(loan,customer,emi+1);
   const ledgerRows=advanceLedger.filter(x=>x.loan_id===loan.id&&Number(x.applied_week_no)===emi&&["cash_applied","advance_adjusted"].includes(x.entry_type));
   const ledgerPaid=ledgerRows.reduce((sum,x)=>sum+Number(x.amount||0),0);
   const marker=advanceMarkerAmount(loan,emi);let paid=marker+ledgerPaid;
   if(!ledgerRows.length&&!marker){const startTime=due.getTime(),endTime=nextDue?nextDue.getTime():Infinity;paid+=payments.filter(p=>p.loan_id===loan.id&&!p.is_reversal&&!p.offline_pending).filter(p=>{const t=new Date(p.paid_at||p.created_at||"").getTime();return Number.isFinite(t)&&t>=startTime&&t<endTime;}).reduce((sum,p)=>sum+Number(p.amount||0),0);}
   const emiAmount=Number(ledgerRows.find(x=>Number(x.emi_amount_at_allocation)>0)?.emi_amount_at_allocation||loan.emi_amount||0);
   const remaining=rupee(Math.max(0,emiAmount-Math.max(0,paid)));
   if(remaining>0.009)previousOdRows.push({customer,loan,emi,dueDate:dueKey,demand:emiAmount,received:rupee(Math.min(emiAmount,Math.max(0,paid))),remaining,status:paid>0?"PART PAYMENT":"PREVIOUS OD"});
  }
 }
 previousOdRows.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||String(a.customer.full_name||"").localeCompare(String(b.customer.full_name||"")));
 const receiptRows=payments.filter(p=>!p.is_reversal&&!p.offline_pending&&dateOnlyLocal(p.paid_at||p.created_at)===date&&(!collectorId||p.collector_id===collectorId)).sort((a,b)=>new Date(a.paid_at||a.created_at)-new Date(b.paid_at||b.created_at));
 const advanceRows=advanceLedger.filter(x=>x.entry_type==="advance_received"&&dateOnlyLocal(x.event_date)===date&&(!collectorId||!x.collector_id||x.collector_id===collectorId));
 const closedRows=[];
 for(const loan of loans.filter(l=>l.status==="closed"&&!l.is_archived)){
  const customer=customerById.get(loan.customer_id);if(!customer||(!selectedDay?false:customer.collection_day!==selectedDay)|| (collectorId&&customer.assigned_collector!==collectorId))continue;
  const loanPayments=payments.filter(p=>p.loan_id===loan.id&&!p.is_reversal&&!p.offline_pending).sort((a,b)=>new Date(b.paid_at||b.created_at)-new Date(a.paid_at||a.created_at));
  const finalPayment=loanPayments[0];if(!finalPayment||dateOnlyLocal(finalPayment.paid_at||finalPayment.created_at)!==date)continue;
  closedRows.push({customer,loan,amount:rupee(finalPayment.amount),date,status:"LOAN CLOSURE"});
 }
 const allDayRows=[...collectedRows,...pendingRows],customerCount=new Set(allDayRows.map(x=>x.customer.id)).size;
 const totalDemand=rupee(allDayRows.reduce((s,x)=>s+x.demand,0));
 const collectedAmount=rupee(collectedRows.reduce((s,x)=>s+x.demand,0));
 const pendingAmount=rupee(pendingRows.reduce((s,x)=>s+x.remaining,0));
 const receivedAmount=rupee(allDayRows.reduce((s,x)=>s+x.received,0));
 const totalCollected=rupee(receiptRows.reduce((s,p)=>s+Number(p.amount||0),0));
 const advanceAmount=rupee(advanceRows.reduce((s,x)=>s+Number(x.amount||0),0));
 const pendingCustomerCount=new Set(pendingRows.map(x=>x.customer.id)).size;
 $("dayDemandCustomers").textContent=String(customerCount);
 $("dayDemandTotal").textContent=money(totalDemand);
 $("dayDemandCollected").textContent=collectedRows.length+" EMI · "+money(collectedAmount);
 $("dayDemandPending").textContent=pendingCustomerCount+" ग्राहक · "+money(pendingAmount);
 $("dayDemandReceipts").innerHTML=receiptRows.map(p=>{const c=customerById.get(p.customer_id),l=loans.find(x=>x.id===p.loan_id),stamp=new Date(p.paid_at||p.created_at||"");return '<tr><td>'+esc((p.id||p.client_tx_id||"").slice(0,8).toUpperCase())+'</td><td>'+esc(formatCustomerId(c?.customer_code))+' · '+esc(c?.full_name||"—")+'</td><td>'+esc(l?.loan_reference||"—")+'</td><td>'+(Number.isNaN(stamp.getTime())?"—":esc(stamp.toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})))+'</td><td>'+esc(p.payment_mode||"cash")+'</td><td>'+money(p.amount)+'</td></tr>';}).join("")||'<tr><td colspan="6" class="empty">इस तारीख की कोई Receipt नहीं मिली।</td></tr>';
 const emiHtml=r=>'<tr><td>'+esc(formatCustomerId(r.customer.customer_code))+'</td><td>'+esc(r.customer.full_name||"—")+'</td><td>'+esc(r.customer.center_name||"—")+'</td><td>'+esc(r.loan.loan_reference||"—")+'</td><td>'+r.emi+'</td><td>'+esc(r.dueDate)+'</td><td>'+money(r.demand)+'</td><td>'+money(r.received)+'</td><td><strong>'+money(r.remaining)+'</strong></td></tr>';
 $("dayDemandCollectedRows").innerHTML=collectedRows.map(emiHtml).join("")||'<tr><td colspan="9" class="empty">इस दिन कोई पूरी EMI जमा नहीं हुई।</td></tr>';
 $("dayDemandPendingRows").innerHTML=pendingRows.map(emiHtml).join("")||'<tr><td colspan="9" class="empty">इस दिन कोई EMI Pending / OD नहीं है।</td></tr>';
 const previousOdAmount=rupee(previousOdRows.reduce((sum,x)=>sum+x.remaining,0)),previousOdCustomerCount=new Set(previousOdRows.map(x=>x.customer.id)).size;
 $("dayPreviousOdSummary").textContent=previousOdCustomerCount+" ग्राहक · "+money(previousOdAmount);
 $("dayPreviousOdRows").innerHTML=previousOdRows.map(x=>'<tr><td>'+esc(formatCustomerId(x.customer.customer_code))+'</td><td>'+esc(x.customer.full_name||"—")+'</td><td>'+esc(x.loan.loan_reference||"—")+'</td><td>'+x.emi+'</td><td>'+esc(x.dueDate)+'</td><td>'+money(x.demand)+'</td><td>'+money(x.received)+'</td><td><strong>'+money(x.remaining)+'</strong></td><td>'+esc(x.status)+'</td></tr>').join("")||'<tr><td colspan="9" class="empty">चुनी हुई तारीख से पहले कोई पुरानी OD नहीं है।</td></tr>';
 const totalOdAmount=rupee(previousOdAmount+pendingAmount);
  dayDemandReport={date,selectedDay,customerCount,totalDemand,collectedAmount,pendingAmount,receivedAmount,totalCollected,advanceAmount,advanceRows,closedRows,pendingCustomerCount,collectedRows,pendingRows,previousOdRows,previousOdAmount,previousOdCustomerCount,totalOdAmount,receiptRows};
}
function printDayDemandReport(){
 if(!dayDemandReport)loadDayDemandReport();if(!dayDemandReport)return;const r=dayDemandReport,customerById=new Map(customers.map(c=>[c.id,c]));
 const rowsHtml=items=>items.map(x=>'<tr><td>'+esc(formatCustomerId(x.customer.customer_code))+'</td><td>'+esc(x.customer.full_name||"—")+'</td><td>'+esc(x.loan.loan_reference||"—")+'</td><td>'+x.emi+'</td><td>'+esc(x.dueDate)+'</td><td>'+money(x.demand)+'</td><td>'+money(x.received)+'</td><td>'+money(x.remaining)+'</td><td><b>'+esc(x.status)+'</b></td></tr>').join("");
 const receiptHtml=r.receiptRows.map(p=>{const c=customerById.get(p.customer_id),l=loans.find(x=>x.id===p.loan_id),stamp=new Date(p.paid_at||p.created_at||"");return '<tr><td>'+esc(formatCustomerId(c?.customer_code))+' · '+esc(c?.full_name||"—")+'</td><td>'+esc(l?.loan_reference||"—")+'</td><td>'+esc(p.payment_mode||"cash")+'</td><td>'+money(p.amount)+'</td><td>'+(Number.isNaN(stamp.getTime())?"—":esc(stamp.toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})))+'</td></tr>';}).join("");
 const advanceHtml=r.advanceRows.map(x=>{const c=customerById.get(x.customer_id),l=loans.find(z=>z.id===x.loan_id);return '<tr><td>'+esc(formatCustomerId(c?.customer_code))+' · '+esc(c?.full_name||"—")+'</td><td>'+esc(l?.loan_reference||"—")+'</td><td>'+money(x.amount)+'</td><td>ADVANCE RECEIVED</td></tr>';}).join("");
 const closureHtml=r.closedRows.map(x=>'<tr><td>'+esc(formatCustomerId(x.customer.customer_code))+' · '+esc(x.customer.full_name||"—")+'</td><td>'+esc(x.loan.loan_reference||"—")+'</td><td>'+money(x.amount)+'</td><td>LOAN CLOSURE</td></tr>').join("");
 const modes={cash:0,upi:0,bank_transfer:0};r.receiptRows.forEach(p=>{const m=p.payment_mode||"cash";if(Object.prototype.hasOwnProperty.call(modes,m))modes[m]+=Number(p.amount||0);});
 const body='<div class="settlement-print"><header><h2>ARK JAN SAMRIDDHI FOUNDATION</h2><h3>DAILY COLLECTION REPORT</h3><p>तारीख: '+esc(r.date)+' | Collection Day: '+esc(r.selectedDay)+'</p></header><section class="totals"><div><small>Total Demand</small><b>'+money(r.totalDemand)+'</b></div><div><small>Total Collected (Actual Receipts)</small><b>'+money(r.totalCollected)+'</b><small>'+esc(amountInWords(r.totalCollected,true))+'</small></div><div><small>आज की EMI बाकी / OD</small><b>'+money(r.pendingAmount)+'</b><small>'+r.pendingCustomerCount+' ग्राहक</small></div><div><small>कुल OD (पुरानी + नई)</small><b>'+money(r.totalOdAmount)+'</b><small>दोनों OD का कुल बकाया</small></div><div><small>पूरी EMI वाले ग्राहक</small><b>'+new Set(r.collectedRows.map(x=>x.customer.id)).size+'</b></div><div><small>Advance Received</small><b>'+money(r.advanceAmount)+'</b></div><div><small>Loan Closure</small><b>'+r.closedRows.length+' खाते</b></div></section><p><b>Cash:</b> '+money(modes.cash)+' &nbsp; <b>UPI:</b> '+money(modes.upi)+' &nbsp; <b>Bank:</b> '+money(modes.bank_transfer)+' &nbsp; <b>Demand पर Received:</b> '+money(r.receivedAmount)+'</p><h3>1. COLLECTED CUSTOMERS — पूरी EMI</h3><table><thead><tr><th>Customer ID</th><th>Customer Name</th><th>Loan Ref</th><th>EMI</th><th>Due Date</th><th>Demand</th><th>Received</th><th>Balance</th><th>Status</th></tr></thead><tbody>'+rowsHtml(r.collectedRows)+'</tbody></table><h3>2. UNCOLLECTED / PART PAYMENT — OD CUSTOMERS</h3><table><thead><tr><th>Customer ID</th><th>Customer Name</th><th>Loan Ref</th><th>EMI</th><th>Due Date</th><th>Demand</th><th>Received</th><th>Balance</th><th>Status</th></tr></thead><tbody>'+rowsHtml(r.pendingRows)+'</tbody></table><h3>3. PREVIOUS OD — पुराना बकाया (आज की Demand से अलग)</h3><p><b>पुराने OD ग्राहक:</b> '+r.previousOdCustomerCount+' &nbsp; <b>पुराना OD कुल:</b> '+money(r.previousOdAmount)+'</p><table><thead><tr><th>Customer ID</th><th>Customer Name</th><th>Loan Ref</th><th>EMI</th><th>Due Date</th><th>Demand</th><th>Received</th><th>OD Balance</th><th>Status</th></tr></thead><tbody>'+rowsHtml(r.previousOdRows)+'</tbody></table><h3>4. ADVANCE RECEIVED</h3><table><thead><tr><th>Customer</th><th>Loan Ref</th><th>Advance Amount</th><th>Status</th></tr></thead><tbody>'+(advanceHtml||'<tr><td colspan="4">आज कोई नया Advance जमा नहीं हुआ।</td></tr>')+'</tbody></table><h3>5. LOAN CLOSURE</h3><table><thead><tr><th>Customer</th><th>Loan Ref</th><th>Final Receipt</th><th>Status</th></tr></thead><tbody>'+(closureHtml||'<tr><td colspan="4">आज कोई Loan Closure दर्ज नहीं मिला।</td></tr>')+'</tbody></table><h3>6. TODAY RECEIPTS — PAYMENT DETAILS</h3><table><thead><tr><th>Customer</th><th>Loan Ref</th><th>Mode</th><th>Amount</th><th>Time</th></tr></thead><tbody>'+(receiptHtml||'<tr><td colspan="5">आज कोई सफल Receipt नहीं मिली।</td></tr>')+'</tbody></table><footer>System generated report • Reversed / Offline Pending payments excluded. Advance is shown separately and is not added again to EMI demand collection.</footer></div>';
 openAjsfPrint("AJSF Daily Collection Report",body,'@page{size:A4 landscape;margin:7mm}body{font-size:8pt}.settlement-print h2{text-align:center;color:#123f35;margin:0}.settlement-print h3{margin:12px 0 5px;color:#123f35}.settlement-print header p{text-align:center}.settlement-print .totals{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0}.settlement-print .totals div{border:1px solid #cbd8d0;background:#edf5f0;padding:7px}.settlement-print .totals small,.settlement-print .totals b{display:block}.settlement-print .totals b{font-size:12pt;margin-top:3px}table{width:100%;border-collapse:collapse;margin:5px 0 10px}th,td{border:1px solid #999;padding:4px;text-align:left}th{background:#eaf1ed}footer{text-align:center;margin-top:10px;font-size:8pt}');
}
function printCombinedOdReport(){
 if(!dayDemandReport)loadDayDemandReport();
 if(!dayDemandReport)return;
 const r=dayDemandReport;
 const rowsHtml=items=>items.map(x=>'<tr><td>'+esc(formatCustomerId(x.customer.customer_code))+'</td><td>'+esc(x.customer.full_name||"—")+'</td><td>'+esc(x.loan.loan_reference||"—")+'</td><td>'+x.emi+'</td><td>'+esc(x.dueDate)+'</td><td>'+money(x.demand)+'</td><td>'+money(x.received)+'</td><td><strong>'+money(x.remaining)+'</strong></td><td>'+esc(x.status)+'</td></tr>').join("");
 const previousRows=rowsHtml(r.previousOdRows),todayRows=rowsHtml(r.pendingRows);
 const body='<div class="settlement-print od-only-report"><header><h2>ARK JAN SAMRIDDHI FOUNDATION</h2><h3>COMBINED OD REPORT — पुरानी OD + नई OD</h3><p>रिपोर्ट तारीख: '+esc(r.date)+' | Collection Day: '+esc(r.selectedDay)+'</p></header><section class="totals"><div><small>पुरानी OD</small><b>'+money(r.previousOdAmount)+'</b><small>'+r.previousOdCustomerCount+' ग्राहक</small></div><div><small>नई OD — आज की Pending / Partial EMI</small><b>'+money(r.pendingAmount)+'</b><small>'+r.pendingCustomerCount+' ग्राहक</small></div><div><small>कुल OD — पुरानी + नई</small><b>'+money(r.totalOdAmount)+'</b><small>दोनों का कुल बकाया</small></div></section><h3>1. PREVIOUS OD — पुराना बकाया</h3><table><thead><tr><th>Customer ID</th><th>Customer Name</th><th>Loan Ref</th><th>EMI No.</th><th>Due Date</th><th>Demand</th><th>Received</th><th>OD Balance</th><th>Status</th></tr></thead><tbody>'+(previousRows||'<tr><td colspan="9">कोई पुरानी OD नहीं है।</td></tr>')+'</tbody></table><h3>2. NEW OD — आज की बाकी / Partial EMI</h3><table><thead><tr><th>Customer ID</th><th>Customer Name</th><th>Loan Ref</th><th>EMI No.</th><th>Due Date</th><th>Demand</th><th>Received</th><th>OD Balance</th><th>Status</th></tr></thead><tbody>'+(todayRows||'<tr><td colspan="9">आज कोई नई OD नहीं है।</td></tr>')+'</tbody></table><footer>पुरानी OD और आज की नई OD अलग-अलग दिखाई गई हैं। कुल OD = पुरानी OD + आज की नई OD। यह रिपोर्ट केवल मौजूदा रिकॉर्ड पढ़ती है; कोई भुगतान या लोन रिकॉर्ड नहीं बदलता।</footer></div>';
 openAjsfPrint("AJSF Combined OD Report",body,'@page{size:A4 landscape;margin:7mm}body{font-size:8pt}.od-only-report h2{text-align:center;color:#123f35;margin:0}.od-only-report h3{margin:12px 0 5px;color:#123f35}.od-only-report header p{text-align:center}.od-only-report .totals{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}.od-only-report .totals div{border:1px solid #cbd8d0;background:#edf5f0;padding:9px}.od-only-report .totals small,.od-only-report .totals b{display:block}.od-only-report .totals b{font-size:14pt;margin-top:3px}table{width:100%;border-collapse:collapse;margin:5px 0 10px}th,td{border:1px solid #999;padding:4px;text-align:left}th{background:#eaf1ed}footer{text-align:center;margin-top:12px;font-size:8pt}');
}
function settlementDateKey(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function settlementTotalsFor(collectorId, date) {
  const totals = {cash:0,upi:0,bank_transfer:0};
  payments.filter(p => p.collector_id === collectorId && !p.is_reversal && settlementDateKey(p.paid_at || p.created_at) === date)
    .forEach(p => { const mode = p.payment_mode || "cash"; if (Object.prototype.hasOwnProperty.call(totals,mode)) totals[mode] += Number(p.amount || 0); });
  Object.keys(totals).forEach(k => totals[k] = Math.round(totals[k]*100)/100);
  return totals;
}
async function loadDailySettlement() {
  if (!canAdmin()) return;
  const dateInput = $("settlementDate");
  if (!dateInput.value) dateInput.value = localDateValue();
  const date = dateInput.value;
  const body = $("settlementRows");
  body.innerHTML = '<tr><td colspan="9" class="empty">Settlement डेटा लोड हो रहा है…</td></tr>';
  try {
    const [staffResult, recordsResult] = await Promise.all([
      supabase.from("profiles").select("id,full_name,staff_code").eq("role","collector").eq("is_active",true).order("full_name"),
      supabase.from("daily_collection_settlements").select("*").eq("settlement_date",date)
    ]);
    if (staffResult.error) throw staffResult.error;
    if (recordsResult.error) throw recordsResult.error;
    settlementCollectors = staffResult.data || [];
    const dayCollector = $("demandReportCollector");
    if (dayCollector) {
      const selectedDayCollector = dayCollector.value;
      dayCollector.innerHTML = '<option value="">सभी Collector</option>' + settlementCollectors.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.full_name)+'</option>').join("");
      if (selectedDayCollector) dayCollector.value = selectedDayCollector;
    }
    const reportCollector = $("settlementReportCollector");
    if (reportCollector) {
      const selected = reportCollector.value;
      reportCollector.innerHTML = '<option value="">सभी Collector</option>' + settlementCollectors.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.full_name)+'</option>').join("");
      if (selected) reportCollector.value = selected;
    }
    dailySettlements = recordsResult.data || [];
    if (!settlementCollectors.length) {
      body.innerHTML = '<tr><td colspan="9" class="empty">कोई Active Collector नहीं मिला।</td></tr>';
      return;
    }
    body.innerHTML = settlementCollectors.map(staff => {
      const system = settlementTotalsFor(staff.id,date);
      const saved = dailySettlements.find(x => x.collector_id === staff.id);
      const approved = saved?.status === "approved";
      const deposited = {cash:Number(saved?.deposited_cash ?? 0),upi:Number(saved?.deposited_upi ?? 0),bank_transfer:Number(saved?.deposited_bank ?? 0)};
      const difference = (system.cash+system.upi+system.bank_transfer) - (deposited.cash+deposited.upi+deposited.bank_transfer);
      const lock = approved ? "disabled" : "";
      const status = approved ? "Approved" : saved ? "Draft Saved" : "Not Settled";
      const input = (kind,val) => '<input type="number" min="0" step="0.01" inputmode="decimal" data-settlement-kind="'+kind+'" data-collector-id="'+esc(staff.id)+'" value="'+Number(val||0).toFixed(2)+'" '+lock+' style="width:92px">';
      return '<tr data-settlement-row="'+esc(staff.id)+'"><td><strong>'+esc(staff.full_name)+'</strong><br><small>'+esc(staff.staff_code||"")+'</small></td><td>'+money(system.cash)+'</td><td>'+money(system.upi)+'</td><td>'+money(system.bank_transfer)+'</td><td>'+input("cash",deposited.cash)+'</td><td>'+input("upi",deposited.upi)+'</td><td>'+input("bank_transfer",deposited.bank_transfer)+'</td><td><strong>'+money(difference)+'</strong></td><td><span>'+status+'</span><br>'+(approved ? '<small>By '+esc(saved.approved_by||"Admin")+'</small>' : '<button type="button" class="secondary" data-settlement-action="save" data-collector-id="'+esc(staff.id)+'">Draft सेव करें</button> <button type="button" data-settlement-action="approve" data-collector-id="'+esc(staff.id)+'" '+(saved ? "" : "disabled")+(Math.abs(difference)>0.009 ? ' title="अंतर होने पर भी Approval संभव है; पहले जाँच लें।"' : '')+'>Approve</button>')+'</td></tr>';
    }).join("");
    loadDayDemandReport();
  } catch (error) {
    body.innerHTML = '<tr><td colspan="9" class="empty">Settlement लोड नहीं हुआ: '+esc(error?.message||String(error))+'</td></tr>';
  }
}

let settlementReportData = [];
function settlementReportTotals(row) {
  const expected = Number(row.expected_cash||0)+Number(row.expected_upi||0)+Number(row.expected_bank||0);
  const deposited = Number(row.deposited_cash||0)+Number(row.deposited_upi||0)+Number(row.deposited_bank||0);
  return {expected,deposited,difference:expected-deposited};
}
async function loadSettlementReport() {
  if (!canAdmin()) return;
  const from = $("settlementReportFrom")?.value || localDateValue();
  const to = $("settlementReportTo")?.value || from;
  const collector = $("settlementReportCollector")?.value || "";
  const status = $("settlementReportStatus")?.value || "";
  const body = $("settlementReportRows");
  if (from > to) { showMessage("From Date, To Date से पहले होनी चाहिए।","warn"); return; }
  body.innerHTML = '<tr><td colspan="9" class="empty">रिपोर्ट लोड हो रही है…</td></tr>';
  try {
    // Date boundaries are India-local because collection dates are recorded in IST.
    const nextDay = new Date(to + "T00:00:00");
    nextDay.setDate(nextDay.getDate() + 1);
    const toExclusive = [nextDay.getFullYear(),String(nextDay.getMonth()+1).padStart(2,"0"),String(nextDay.getDate()).padStart(2,"0")].join("-");

    const staffQuery = supabase.from("profiles").select("id,full_name,staff_code").eq("role","collector");
    const [staffResult, settlementResult] = await Promise.all([
      collector ? staffQuery.eq("id",collector) : staffQuery.order("full_name"),
      supabase.from("daily_collection_settlements").select("*").gte("settlement_date",from).lte("settlement_date",to)
        .order("settlement_date",{ascending:false})
    ]);
    if (staffResult.error) throw staffResult.error;
    if (settlementResult.error) throw settlementResult.error;
    const staffById = {};
    (staffResult.data || []).forEach(x => { staffById[x.id] = x.full_name + (x.staff_code ? " ("+x.staff_code+")" : ""); });

    // Read actual payments for the selected period, including older rows beyond the first 1,000.
    let paymentRows = [];
    for (let offset = 0; ; offset += 1000) {
      let paymentQuery = supabase.from("payments").select("id,collector_id,amount,paid_at,created_at,payment_mode,is_reversal")
        .gte("paid_at",from+"T00:00:00+05:30").lt("paid_at",toExclusive+"T00:00:00+05:30")
        .order("paid_at",{ascending:true}).range(offset,offset+999);
      if (collector) paymentQuery = paymentQuery.eq("collector_id",collector);
      const result = await paymentQuery;
      if (result.error) throw result.error;
      paymentRows.push(...(result.data || []));
      if (!result.data || result.data.length < 1000) break;
    }

    const rowsByKey = new Map();
    const ensureRow = (date, collectorId) => {
      const key = date+"|"+collectorId;
      if (!rowsByKey.has(key)) rowsByKey.set(key,{
        settlement_date:date,collector_id:collectorId,
        collector_name:staffById[collectorId] || "Collector",
        expected_cash:0,expected_upi:0,expected_bank:0,
        deposited_cash:0,deposited_upi:0,deposited_bank:0,
        status:"not_settled"
      });
      return rowsByKey.get(key);
    };

    // Actual collection comes from payments, not from saved settlement drafts.
    paymentRows.forEach(p => {
      if (p.is_reversal || !p.collector_id) return;
      const date = settlementDateKey(p.paid_at || p.created_at);
      if (!date || date < from || date > to) return;
      const row = ensureRow(date,p.collector_id);
      const mode = p.payment_mode || "cash";
      const amount = Number(p.amount || 0);
      if (mode === "cash") row.expected_cash += amount;
      else if (mode === "upi") row.expected_upi += amount;
      else if (mode === "bank_transfer") row.expected_bank += amount;
    });

    // Merge saved deposits and approval state without replacing payment-derived totals.
    (settlementResult.data || []).forEach(saved => {
      const row = ensureRow(saved.settlement_date,saved.collector_id);
      row.deposited_cash = Number(saved.deposited_cash || 0);
      row.deposited_upi = Number(saved.deposited_upi || 0);
      row.deposited_bank = Number(saved.deposited_bank || 0);
      row.status = saved.status === "approved" ? "approved" : "pending";
      row.settlement_id = saved.id;
      row.approved_at = saved.approved_at;
    });

    settlementReportData = [...rowsByKey.values()]
      .filter(x => !collector || x.collector_id === collector)
      .filter(x => !status || (status === "approved" ? x.status === "approved" : x.status !== "approved"))
      .map(x => {
        x.expected_cash = Math.round(x.expected_cash*100)/100;
        x.expected_upi = Math.round(x.expected_upi*100)/100;
        x.expected_bank = Math.round(x.expected_bank*100)/100;
        x.status_label = x.status === "approved" ? "Approved" : x.status === "pending" ? "Pending / Draft" : "Not Settled";
        return x;
      })
      .sort((a,b) => b.settlement_date.localeCompare(a.settlement_date) || a.collector_name.localeCompare(b.collector_name));

    const sum = settlementReportData.reduce((a,x) => {
      const t = settlementReportTotals(x);
      a.expected += t.expected; a.deposited += t.deposited; a.difference += t.difference;
      if (x.status === "approved") a.approved++; else a.pending++;
      return a;
    },{expected:0,deposited:0,difference:0,approved:0,pending:0});
    $("settlementReportExpected").textContent = money(sum.expected);
    $("settlementReportDeposited").textContent = money(sum.deposited);
    $("settlementReportDifference").textContent = money(sum.difference);
    $("settlementReportStatusCount").textContent = sum.approved+" / "+sum.pending;
    body.innerHTML = settlementReportData.length ? settlementReportData.map(x => {
      const t = settlementReportTotals(x);
      return '<tr><td>'+esc(x.settlement_date)+'</td><td>'+esc(x.collector_name)+'</td><td>'+money(t.expected)+'</td><td>'+money(t.deposited)+'</td><td>'+money(t.difference)+'</td><td>'+money(x.expected_cash)+' / '+money(x.deposited_cash)+'</td><td>'+money(x.expected_upi)+' / '+money(x.deposited_upi)+'</td><td>'+money(x.expected_bank)+' / '+money(x.deposited_bank)+'</td><td>'+esc(x.status_label)+'</td></tr>';
    }).join("") : '<tr><td colspan="9" class="empty">इस अवधि में कोई Collection या Settlement रिकॉर्ड नहीं मिला।</td></tr>';
  } catch(error) {
    settlementReportData = [];
    body.innerHTML = '<tr><td colspan="9" class="empty">रिपोर्ट नहीं खुली: '+esc(error?.message||String(error))+'</td></tr>';
    showMessage("Settlement Report लोड नहीं हुई।","error");
  }
}
function downloadSettlementReportCsv() {
  if (!settlementReportData.length) return showMessage("पहले रिपोर्ट देखें; डाउनलोड के लिए कोई रिकॉर्ड नहीं है।","warn");
  const columns = [["Date","settlement_date"],["Collector","collector_name"],["System Cash","expected_cash"],["Deposited Cash","deposited_cash"],["System UPI","expected_upi"],["Deposited UPI","deposited_upi"],["System Bank","expected_bank"],["Deposited Bank","deposited_bank"],["System Total","expected_total"],["Deposited Total","deposited_total"],["Difference","difference"],["Status","status"]];
  const quote = v => '"'+String(v??"").replace(/"/g,'""')+'"';
  const rows = [columns.map(x=>quote(x[0])).join(",")];
  settlementReportData.forEach(x=>{
    const t=settlementReportTotals(x);
    const values={...x,expected_total:t.expected,deposited_total:t.deposited,difference:t.difference};
    rows.push(columns.map(c=>quote(values[c[1]])).join(","));
  });
  const blob=new Blob(["\ufeff"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"});
  triggerBrowserDownload(blob,"AJSF-Settlement-Report.csv",120000);
}
function settlementReportPrintHtml() {
  const from = $("settlementReportFrom")?.value || "";
  const to = $("settlementReportTo")?.value || from;
  const collector = $("settlementReportCollector")?.selectedOptions?.[0]?.textContent || "सभी Collector";
  const status = $("settlementReportStatus")?.selectedOptions?.[0]?.textContent || "सभी Status";
  const totals = settlementReportData.reduce((sum,row) => {
    const t=settlementReportTotals(row);
    sum.expected+=t.expected; sum.deposited+=t.deposited; sum.difference+=t.difference;
    return sum;
  },{expected:0,deposited:0,difference:0});
  const rows = settlementReportData.map(row => {
    const t=settlementReportTotals(row);
    return '<tr><td>'+esc(row.settlement_date)+'</td><td>'+esc(row.collector_name)+'</td><td>'+money(t.expected)+'</td><td>'+money(t.deposited)+'</td><td>'+money(t.difference)+'</td><td>'+money(row.expected_cash)+' / '+money(row.deposited_cash)+'</td><td>'+money(row.expected_upi)+' / '+money(row.deposited_upi)+'</td><td>'+money(row.expected_bank)+' / '+money(row.deposited_bank)+'</td><td>'+esc(row.status_label)+'</td></tr>';
  }).join("");
  return '<div class="settlement-print"><header><h2>ARK JAN SAMRIDDHI FOUNDATION</h2><h3>Daily Collection Settlement Report</h3><p>अवधि: '+esc(from)+' से '+esc(to)+' | Collector: '+esc(collector)+' | Status: '+esc(status)+'</p></header><section class="totals"><div><small>System Collection</small><b>'+money(totals.expected)+'</b></div><div><small>जमा राशि</small><b>'+money(totals.deposited)+'</b></div><div><small>अंतर</small><b>'+money(totals.difference)+'</b></div></section><table><thead><tr><th>तारीख</th><th>Collector</th><th>System Total</th><th>जमा Total</th><th>अंतर</th><th>Cash (System / जमा)</th><th>UPI (System / जमा)</th><th>Bank (System / जमा)</th><th>Status</th></tr></thead><tbody>'+rows+'</tbody></table><footer>Generated from AJSF Online</footer></div>';
}
async function downloadSettlementReportPdf() {
  const button=$("downloadSettlementReportPdfBtn");
  if (!settlementReportData.length) return showMessage("पहले रिपोर्ट देखें; डाउनलोड के लिए कोई रिकॉर्ड नहीं है।","warn");
  setBusy(button,true,"PDF तैयार हो रही है…");
  let area;
  try {
    area=document.createElement("div");
    area.id="settlementReportPdfArea";
    area.style.cssText="position:fixed;left:-12000px;top:0;width:1100px;padding:28px;background:#fff;color:#172923;font:14px Arial,sans-serif";
    area.innerHTML=settlementReportPrintHtml()+'<style>.settlement-print h2{margin:0;color:#123f35;text-align:center;font-size:22px}.settlement-print h3{text-align:center;margin:5px 0 10px}.settlement-print header p{text-align:center;margin:6px 0 14px}.settlement-print .totals{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}.settlement-print .totals div{padding:10px;border:1px solid #cbd8d0;background:#edf5f0}.settlement-print .totals small,.settlement-print .totals b{display:block}.settlement-print .totals b{font-size:18px;margin-top:4px}.settlement-print table{width:100%;border-collapse:collapse;font-size:11px}.settlement-print th,.settlement-print td{border:1px solid #9aa99f;padding:7px;text-align:left}.settlement-print th{background:#eaf2ed}.settlement-print footer{text-align:center;margin-top:12px;font-size:10px;color:#60756b}</style>';
    document.body.appendChild(area);
    await downloadElementPdf(area,"AJSF-Daily-Collection-Settlement.pdf",{fitOnePage:true,pageMarginMm:5});
    showMessage("Daily Collection Settlement PDF डाउनलोड हो गई है।","success");
  } catch(error) {
    showMessage("Settlement PDF डाउनलोड नहीं हुई: "+(error?.message||String(error)),"error");
  } finally { area?.remove(); setBusy(button,false); }
}
function printSettlementReport() {
  if (!settlementReportData.length) return showMessage("पहले रिपोर्ट देखें; Print के लिए कोई रिकॉर्ड नहीं है।","warn");
  openAjsfPrint("AJSF Daily Collection Settlement",settlementReportPrintHtml(),`
    @page{size:A4 landscape;margin:8mm}
    body{font-size:9pt}
    .settlement-print h2{text-align:center;font-size:17pt;margin:0;color:#123f35}
    .settlement-print h3{text-align:center;margin:4px 0 8px}
    .settlement-print header p{text-align:center;margin:5px 0 10px}
    .settlement-print .totals{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}
    .settlement-print .totals div{padding:7px;border:1px solid #cbd8d0;background:#edf5f0}
    .settlement-print .totals small,.settlement-print .totals b{display:block}
    .settlement-print .totals b{font-size:12pt;margin-top:3px}
    .settlement-print table{font-size:8pt}
    .settlement-print th,.settlement-print td{padding:5px}
    .settlement-print footer{text-align:center;margin-top:8px;font-size:8pt}
  `);
}

async function handleDailySettlementAction(button) {
  if (!canAdmin()) return;
  const collectorId = button.dataset.collectorId;
  const date = $("settlementDate")?.value || localDateValue();
  const saved = dailySettlements.find(x => x.collector_id === collectorId);
  if (saved?.status === "approved") return showMessage("यह Settlement पहले ही Approve हो चुका है।","warn");
  const row = $("settlementRows").querySelector('[data-settlement-row="'+collectorId+'"]');
  if (!row) return;
  const getAmount = kind => Math.max(0,Number(row.querySelector('[data-settlement-kind="'+kind+'"]')?.value || 0));
  if (button.dataset.settlementAction === "save") {
    const system = settlementTotalsFor(collectorId,date);
    const payload = {
      settlement_date:date, collector_id:collectorId,
      expected_cash:system.cash, expected_upi:system.upi, expected_bank:system.bank_transfer,
      deposited_cash:getAmount("cash"), deposited_upi:getAmount("upi"), deposited_bank:getAmount("bank_transfer"),
      notes:null, status:"pending", created_by:currentUser.id, approved_by:null, approved_at:null
    };
    setBusy(button,true,"सेव हो रहा है…");
    try {
      const {error} = await supabase.from("daily_collection_settlements").upsert(payload,{onConflict:"settlement_date,collector_id"});
      if (error) throw error;
      showMessage("Collector का Settlement Draft सेव हो गया। अब जाँचकर Approve करें।","success");
      await loadDailySettlement();
    } catch(error) { showMessage("Settlement सेव नहीं हुआ: "+(error?.message||String(error)),"error"); }
    finally { setBusy(button,false); }
  } else if (button.dataset.settlementAction === "approve") {
    if (!saved) return showMessage("पहले Settlement Draft सेव करें।","warn");
    if (!window.confirm("इस Collector का "+date+" का Settlement Approve करना है? Approval के बाद यह रिकॉर्ड लॉक हो जाएगा।")) return;
    setBusy(button,true,"Approve हो रहा है…");
    try {
      const system = settlementTotalsFor(collectorId,date);
      const {error} = await supabase.from("daily_collection_settlements").update({
        expected_cash:system.cash, expected_upi:system.upi, expected_bank:system.bank_transfer,
        deposited_cash:getAmount("cash"), deposited_upi:getAmount("upi"), deposited_bank:getAmount("bank_transfer"),
        status:"approved",approved_by:currentUser.id,approved_at:new Date().toISOString()
      }).eq("id",saved.id).eq("status","pending");
      if (error) throw error;
      showMessage("Daily Collection Settlement सफलतापूर्वक Approve हो गया।","success");
      await loadDailySettlement();
    } catch(error) { showMessage("Approval नहीं हुआ: "+(error?.message||String(error)),"error"); }
    finally { setBusy(button,false); }
  }
}

async function logout() {
  const btn = $("loginBtn");
  let signOutError = null;
  try {
    if (ajsfDutySessionId) {
      await supabase.rpc("ajs_end_duty");
      window.AJSFNativeTracking?.stopTracking?.();
      ajsfDutySessionId = null;
    }
    const { error } = await supabase.auth.signOut({ scope:"local" });
    signOutError = error || null;
  } catch (error) {
    signOutError = error;
  } finally {
    stopAjsfDutyWatch();
    currentUser = null; profile = null;
    $("dashboardCard").classList.add("hidden");
    $("loginCard").classList.remove("hidden");
    $("appShell").classList.remove("logged-in");
    $("loginForm").reset();
    setBusy(btn,false);
    btn.disabled = false;
    showMessage(signOutError
      ? "इस डिवाइस से लॉगआउट कर दिया गया। सर्वर से session revoke नहीं हो पाया; इंटरनेट जाँचें।"
      : "आप लॉगआउट हो गए हैं।", signOutError ? "warn" : "info");
  }
}

async function boot() {
  if (!SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.includes("PASTE_YOUR")) {
    showMessage("src/config.js में Supabase Publishable Key डालें।", "error");
    $("loginBtn").disabled = true; return;
  }
  supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./service-worker.js").catch(err => console.warn("AJSF offline app setup failed", err));
  window.addEventListener("online", () => { updateConnectionStatus(); syncQueuedPayments(); });
  window.addEventListener("offline", () => updateConnectionStatus());
  $("loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const btn = $("loginBtn");
    if (btn.disabled) return;
    showMessage("");
    setBusy(btn,true,"लॉगिन हो रहा है…");
    try {
      const loginId = $("loginId").value.trim();
      const password = $("password").value;
      let loginData;
      if (/^[0-9]{10}$/.test(loginId)) {
        const { data: mobileData, error: mobileError } =
          await supabase.functions.invoke("staff-mobile-login", {
            body: { phone: loginId, password }
          });
        if (mobileError) throw mobileError;
        if (!mobileData?.success || !mobileData?.session?.access_token || !mobileData?.session?.refresh_token) {
          throw new Error(mobileData?.error || "मोबाइल लॉगिन सत्यापित नहीं हुआ।");
        }
        const { data: sessionData, error: sessionError } =
          await supabase.auth.setSession({
            access_token: mobileData.session.access_token,
            refresh_token: mobileData.session.refresh_token
          });
        if (sessionError) throw sessionError;
        loginData = sessionData;
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: loginId,
          password
        });
        if (error) throw error;
        loginData = data;
      }
      if (!loginData?.user) throw new Error("Login session नहीं मिला। दोबारा प्रयास करें।");
      currentUser = loginData.user;
      await loadProfile(currentUser);
      renderShell();
      $("customerForm").addEventListener("submit",submitCustomer);
      $("cancelCustomerEdit")?.addEventListener("click",()=>{resetCustomerEditForm();$("customerForm").classList.add("hidden");});
      $("cancelCustomerEdit")?.addEventListener("click",()=>{resetCustomerEditForm();$("customerForm").classList.add("hidden");});
      $("verificationGallery")?.addEventListener("change",e=>setVerificationPhotoFor("customer",e.target.files?.[0]));
      $("verificationHome1Gallery")?.addEventListener("change",e=>setVerificationPhotoFor("home1",e.target.files?.[0]));
      $("verificationHome2Gallery")?.addEventListener("change",e=>setVerificationPhotoFor("home2",e.target.files?.[0]));
      ["aadhaarFront","aadhaarBack","panFront"].forEach(setupIdentityDocEditor);
      document.querySelectorAll("[data-open-camera]").forEach(btn=>btn.addEventListener("click",()=>openVerificationCamera(btn.dataset.openCamera)));
      $("takeVerificationPhoto")?.addEventListener("click",captureVerificationCameraPhoto);
      $("closeVerificationCamera")?.addEventListener("click",stopVerificationCamera);
      $("captureVerificationLocation")?.addEventListener("click",captureVerificationGps);
      $("customerVerificationForm")?.addEventListener("submit",submitCustomerVerification);
      $("verificationCustomer")?.addEventListener("change",event=>loadCustomerVerification(event.target.value));
      $("verificationSignatureGallery")?.addEventListener("change",event=>{const file=event.target.files?.[0];if(!file)return;if(!file.type.startsWith("image/"))return showMessage("हस्ताक्षर की image चुनें।","warn");if(file.size>5*1024*1024)return showMessage("हस्ताक्षर की फोटो 5 MB से छोटी होनी चाहिए।","warn");verificationSignatureFile=file;const preview=$("verificationSignaturePreview");preview.src=URL.createObjectURL(file);preview.classList.remove("hidden");$("verificationSignatureStatus").textContent="हस्ताक्षर की फोटो अपलोड के लिए तैयार है।";});
      $("verificationHistory")?.addEventListener("click",event=>{const button=event.target.closest("[data-verification-id]");if(button)openVerificationPdf(button.dataset.verificationId);});
      $("openVerificationPdf")?.addEventListener("click",()=>openVerificationPdf());
      $("newLoanForm")?.addEventListener("submit",submitNewLoan);
      $("closeLoanForm")?.addEventListener("submit",submitLoanClosure);
      $("newLoanCustomer")?.addEventListener("change",() => {
        lockNewLoanCustomerSelection();
        updateRepeatLoanOptions();
      });
      $("changeNewLoanCustomerBtn")?.addEventListener("click",unlockNewLoanCustomerSelection);
      $("newLoanPrevious")?.addEventListener("change",handlePreviousLoanSelection);
      $("closeLoanSelect")?.addEventListener("change",updateClosurePaymentOptions);
      $("closureDate") && ($("closureDate").value=localDateValue());

      $("paymentForm").addEventListener("submit",submitPayment);
      try {
        await loadAll();
      } catch (dataError) {
        console.error("AJSF dashboard data load failed:",dataError);
        showMessage("डेटा लोड नहीं हुआ: "+(dataError?.message || String(dataError))+" | स्क्रीनशॉट भेजें।","error");
      }
    } catch (err) {
      console.error("AJSF login failed:",err);
      currentUser = null; profile = null;
      try { await supabase.auth.signOut({scope:"local"}); } catch (signOutError) { console.warn("Local session cleanup failed",signOutError); }
      showMessage("लॉगिन नहीं हुआ: "+(err?.message || "नेटवर्क या Auth समस्या")+"। इंटरनेट जाँचकर फिर प्रयास करें।","error");
      $("loginCard").classList.remove("hidden");
      $("dashboardCard").classList.add("hidden");
    } finally {
      setBusy(btn,false);
      btn.disabled = false;
    }
  });
  $("logoutBtn").addEventListener("click", logout);
  $("runDayDemandBtn")?.addEventListener("click",loadDayDemandReport);
  $("downloadDayDemandPdfBtn")?.addEventListener("click",printDayDemandReport);
  $("downloadCombinedOdPdfBtn")?.addEventListener("click",printCombinedOdReport);
  $("demandReportDate")?.addEventListener("change",()=>{const d=new Date($("demandReportDate").value+"T00:00:00");$("demandReportDay").value=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getDay()];loadDayDemandReport();});
  $("demandReportDay")?.addEventListener("change",loadDayDemandReport);
  $("demandReportCollector")?.addEventListener("change",loadDayDemandReport);
  $("printDayDemandBtn")?.addEventListener("click",printDayDemandReport);
  const staffAdminSetupBtn = $("staffAdminSetupBtn");
  if (staffAdminSetupBtn) {
    staffAdminSetupBtn.addEventListener("click", async () => {
      if (!canAdmin()) return;
      const confirmed = window.confirm(
        "तीन Full Admin अकाउंट बनाए जाएँ?\\n\\nRavindra — 8449109044\\nAnuraj Rana — 9219148507\\nKapil — 8273916006\\n\\nतीनों के लिए एक ही अस्थायी पासवर्ड बनेगा।"
      );
      if (!confirmed) return;
      setBusy(staffAdminSetupBtn,true,"Admin अकाउंट बनाए जा रहे हैं…");
      try {
        const { data, error } = await supabase.functions.invoke("quick-handler");
        if (error) throw error;
        if (!data?.success || !data?.initial_password) throw new Error(data?.error || "Account creation result incomplete.");
        showMessage("तीनों Admin अकाउंट बन गए।\\nअस्थायी साझा पासवर्ड (इसे सुरक्षित रखें): " + data.initial_password + "\\nतीनों को यह पासवर्ड निजी रूप से दें; बाद में हर व्यक्ति इसे बदल सकता है।","success");
        staffAdminSetupBtn.disabled = true;
        staffAdminSetupBtn.textContent = "Admin अकाउंट बन गए";
      } catch (err) {
        showMessage("Admin अकाउंट नहीं बने: " + (err?.message || String(err)),"error");
      } finally {
        if (!staffAdminSetupBtn.disabled) setBusy(staffAdminSetupBtn,false);
      }
    });
  }
  $("staffPasswordForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!canAdmin()) return;
    const btn = $("staffPasswordSaveBtn");
    const targetId = $("staffPasswordTarget").value;
    const password = $("staffNewPassword").value;
    const confirmPassword = $("staffConfirmPassword").value;
    if (!targetId) return showMessage("पहले Staff / Collector अकाउंट चुनें।","warn");
    const passwordError = validateStaffPassword(password);
    if (passwordError) return showMessage(passwordError,"warn");
    if (password !== confirmPassword) return showMessage("दोनों पासवर्ड एक जैसे नहीं हैं।","warn");
    if (!window.confirm("चुने गए Staff / Collector का पासवर्ड बदलना है?")) return;
    setBusy(btn,true,"पासवर्ड अपडेट हो रहा है…");
    try {
      const { data, error } = await supabase.functions.invoke("admin-reset-staff-password", {
        body: { target_user_id: targetId, new_password: password }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "पासवर्ड अपडेट नहीं हुआ।");
      $("staffPasswordForm").reset();
      showMessage("पासवर्ड सफलतापूर्वक अपडेट हो गया: " + (data.staff_name || "Staff") + " (" + (data.staff_code || "—") + ")","success");
    } catch (err) {
      console.error("Staff password update failed:",err);
      showMessage("पासवर्ड अपडेट नहीं हुआ: " + (err?.message || String(err)),"error");
    } finally { setBusy(btn,false); }
  });
  $("settlementDate")?.addEventListener("change", loadDailySettlement);
  $("runSettlementReportBtn")?.addEventListener("click", loadSettlementReport);
  $("downloadSettlementReportBtn")?.addEventListener("click", downloadSettlementReportCsv);
  $("downloadSettlementReportPdfBtn")?.addEventListener("click", downloadSettlementReportPdf);
  $("printSettlementReportBtn")?.addEventListener("click", printSettlementReport);
  const reportToday = localDateValue();
  const reportFrom = $("settlementReportFrom"), reportTo = $("settlementReportTo");
  if (reportFrom && !reportFrom.value) { const d=new Date(reportToday+"T00:00:00"); d.setDate(d.getDate()-29); reportFrom.value=settlementDateKey(d); }
  if (reportTo && !reportTo.value) reportTo.value=reportToday;
  document.addEventListener("click", event => {
    if (event.target.closest("#settlementAdminOnly")) loadDailySettlement();
    const action = event.target.closest("[data-settlement-action]");
    if (action) handleDailySettlementAction(action);
  });
  // Delegated listener survives panel redraws and reliably handles day changes.
  document.addEventListener("change", event => {
    if (event.target && ["collectorDemandDay","collectorDemandDate","collectorDemandGroup"].includes(event.target.id)) renderCollectorDemand();
  });
  $("collectorDemandRows")?.addEventListener("click", event => {
    const button = event.target.closest(".demand-collect-btn");
    if (!button) return;
    const customer = customers.find(c => c.id === button.dataset.customerId);
    const loan = loans.find(l => l.id === button.dataset.loanId && l.customer_id === customer?.id && l.status === "active");
    if (!customer || !loan) return showMessage("ग्राहक या Active Loan नहीं मिला। डेटा Refresh करें।", "warn");
    $("payCollectionDay").value = customer.collection_day || "";
    refreshPaymentCustomerOptions();
    $("payCustomer").value = customer.id;
    refreshLoanOptions();
    $("payLoan").value = loan.id;
    $("paymentForm").elements.amount.value = button.dataset.demand;
    $("paymentDate").value = localDateValue();
    $("dashboardCard").classList.add("collector-payment-mode");
    activateTab("payment");
    $("paymentForm").scrollIntoView({behavior:"smooth", block:"start"});
  });
  $("backToDemandBtn")?.addEventListener("click", () => {
    $("dashboardCard").classList.remove("collector-payment-mode");
    activateTab("collector-demand");
  });
  $("payCollectionDay")?.addEventListener("change", refreshPaymentCustomerOptions);
  $("payCustomer").addEventListener("change", refreshLoanOptions);
  $("payLoan").addEventListener("change", renderAdvanceBalanceInfo);
  $("reminderCustomer").addEventListener("change", updateReminderLoanOptions);
  $("reminderLoan").addEventListener("change", buildReminderMessage);
  $("sendWhatsAppReminder").addEventListener("click", () => openReminder("whatsapp"));
  $("sendSmsReminder").addEventListener("click", () => openReminder("sms"));
  $("loanCustomerFilter").addEventListener("change", renderData);
  $("customerCallSearch")?.addEventListener("input", renderCustomerCallResults);
  $("customerCallGroup")?.addEventListener("change", renderCustomerCallResults);
  $("customerCallDay")?.addEventListener("change", renderCustomerCallResults);
  $("customerCallDate")?.addEventListener("change", renderCustomerCallResults);
  $("backToDashboardBtn")?.addEventListener("click", goToDashboard);
  // Customer Register actions are bound directly after each table render above.
  $("ledgerCustomer").addEventListener("change", loadCustomerLedger);
  $("ledgerSearch").addEventListener("input", filterLedgerCustomers);
  $("downloadLedgerPdfBtn").addEventListener("click", () => handleDocumentPdf("downloadLedgerPdfBtn","ledgerPrintArea","AJSF-Customer-Ledger.pdf","Customer Ledger PDF Downloads में सेव हो गई है।",{fitWidthMultiPage:true,pageMarginMm:5}));
  $("printLedgerBtn").addEventListener("click", printCustomerLedger);
  $("scheduleSearch").addEventListener("input", filterScheduleCustomers);
  $("scheduleCustomer").addEventListener("change", populateScheduleLoans);
  $("scheduleLoan").addEventListener("change", renderRepaymentSchedule);
  $("downloadSchedulePdfBtn").addEventListener("click", () => {
    if (!$("scheduleLoan").value) return showMessage("पहले ग्राहक और लोन चुनें।","warn");
    handlePreparedDocumentPdf("downloadSchedulePdfBtn", () => {
      renderRepaymentSchedule();
      if (!$("repaymentSchedulePrint")) throw new Error("Repayment Schedule तैयार नहीं हुआ। ग्राहक और लोन दोबारा चुनें।");
    }, "repaymentSchedulePrint", "AJSF-Repayment-Schedule.pdf", "Repayment Schedule PDF Downloads में सेव हो गई है।", {fitOnePage:true});
  });
  $("printScheduleBtn").addEventListener("click", printRepaymentSchedule);
  $("accountSearch").addEventListener("input", filterCustomerAccounts);
  $("accountHouseFilter").addEventListener("change", filterCustomerAccounts);
  $("accountDayFilter").addEventListener("change", () => { refreshAccountHouseFilter(); filterCustomerAccounts(); });
  $("statementSearch").addEventListener("input", filterStatementCustomers);
  $("statementCustomer").addEventListener("change", renderCustomerStatement);
  $("downloadStatementPdfBtn").addEventListener("click", () => {
    if (!$("statementCustomer").value) return showMessage("पहले ग्राहक चुनें।","warn");
    handlePreparedDocumentPdf("downloadStatementPdfBtn", () => {
      renderCustomerStatement();
      if (!$("statementPrintArea")) throw new Error("Loan Statement तैयार नहीं हुआ। ग्राहक दोबारा चुनें।");
    }, "statementPrintArea", "AJSF-Customer-Loan-Statement.pdf", "Loan Statement PDF Downloads में सेव हो गई है।", {fitWidthMultiPage:true,pageMarginMm:5});
  });
  $("printStatementBtn").addEventListener("click", printCustomerStatement);
  $("printReceiptBtn").addEventListener("click", printReceipt);
  $("downloadReceiptPdfBtn").addEventListener("click", downloadReceiptPdf);
  $("closeReceiptBtn").addEventListener("click", () => $("receiptPanel").classList.add("hidden"));
}
if ($("paymentDate")) $("paymentDate").value = localDateValue();
boot();
