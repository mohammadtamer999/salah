import { COUNTRIES, KEYS, timesFor } from './prayer.js';

const NAMES = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const GRACE = 4 * 60000;
const KEY = 'salah.settings.v1';
const DEF = { cityId: '', lead: 10, adhan: true, vibrate: true };
let S = { ...DEF };
try { S = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

const $ = id => document.getElementById(id);
const root = $('root');
const nf = new Intl.NumberFormat('ar-EG');
const findCity = id => { for (const c of COUNTRIES) for (const x of c.cities) if (x.id === id) return x; return null; };
const countryOf = id => COUNTRIES.find(c => c.id === id.split(':')[0]);
const fmtTime = (ms, tz) => new Intl.DateTimeFormat('ar-EG', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(ms);
const fmtDate = (ms, tz) => new Intl.DateTimeFormat('ar-EG', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(ms);
const two = n => new Intl.NumberFormat('ar-EG', { minimumIntegerDigits: 2, useGrouping: false }).format(n);
const cd = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s % 3600 / 60))}:${two(s % 60)}`; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- audio / vibration / notifications ----------
const audio = new Audio('adhan-makkah.mp3'); audio.preload = 'auto';
let audioReady = false, wake = null, swReg = null, msg = '';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});

function unlock() {
  if (!audioReady) { audio.muted = true; audio.play().then(() => { audio.pause(); audio.currentTime = 0; audio.muted = false; audioReady = true; }).catch(() => { audio.muted = false; }); }
  if (!wake && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { wake = l; l.addEventListener('release', () => { wake = null; }); }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !wake && navigator.wakeLock && audioReady) navigator.wakeLock.request('screen').then(l => { wake = l; }).catch(() => {}); });
const vib = p => { try { return !!navigator.vibrate && navigator.vibrate(p); } catch { return false; } };

async function notify(title, body, tag) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const opts = { body, tag, icon: 'icon.svg', requireInteraction: true, vibrate: [600, 250, 600, 250, 600], lang: 'ar', dir: 'rtl' };
  try { const reg = swReg || (navigator.serviceWorker && await navigator.serviceWorker.getRegistration()); if (reg) { await reg.showNotification(title, opts); return; } } catch {}
  try { new Notification(title, opts); } catch {}
}

let overlay = null;
function fire(a) {
  if (S.vibrate) vib(a.adhan ? [600, 250, 600, 250, 600, 250, 1000] : [400, 200, 400]);
  if (a.adhan && S.adhan) { audio.currentTime = 0; audio.muted = false; audio.play().catch(() => {}); }
  notify(a.title, a.body, a.id);
  overlay = a; renderOverlay();
}
function renderOverlay() {
  let el = $('ov'); if (!overlay) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'ov'; el.className = 'sl-overlay'; el.setAttribute('role', 'alertdialog'); document.body.appendChild(el); }
  el.innerHTML = `<div class="sl-alert"><div class="sl-star">۞</div><h2>${esc(overlay.title)}</h2><p>${esc(overlay.body)}</p><button type="button" class="sl-btn sl-btn-gold" id="ovx">${overlay.adhan ? 'إيقاف الأذان' : 'تمام'}</button></div>`;
  $('ovx').onclick = () => { audio.pause(); audio.currentTime = 0; overlay = null; renderOverlay(); };
}

// ---------- views ----------
function home() {
  root.innerHTML = `<main class="sl-home"><div class="sl-star">۞</div><h1 class="sl-bismillah">بسم الله الرحمن الرحيم</h1><p class="sl-maker">من صنع محمد تامر</p><a class="sl-btn sl-btn-gold" href="#setup" id="go">اضغط للبدء</a><p class="sl-hint">تنبيه قبل كل صلاة، واهتزاز، ثم الأذان</p></main>`;
  $('go').onclick = unlock;
}

function setup() {
  const cur = findCity(S.cityId);
  let cid = cur ? cur.id.split(':')[0] : 'eg';
  const nstate = () => typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const draw = () => {
    const c = COUNTRIES.find(x => x.id === cid);
    const ns = nstate();
    root.innerHTML = `<main class="sl-page"><h2 class="sl-title">قبل ما نبدأ</h2>
    <section class="sl-card"><h3>١. الأذونات</h3>
      <div class="sl-perm"><div><strong>الإشعارات</strong><span>رسالة على الموبايل قبل كل صلاة</span></div><button type="button" id="bn" class="sl-btn sl-small ${ns === 'granted' ? 'sl-done' : ''}">${ns === 'granted' ? 'تم ✓' : ns === 'denied' ? 'مرفوض' : ns === 'unsupported' ? 'غير متاح' : 'اسمح'}</button></div>
      <div class="sl-perm"><div><strong>الاهتزاز</strong><span>الموبايل يهتز مع التنبيه</span></div><button type="button" id="bv" class="sl-btn sl-small ${S._vok ? 'sl-done' : ''}">${S._vok ? 'تم ✓' : 'جرّب'}</button></div>
      ${msg ? `<p class="sl-note" role="status">${esc(msg)}</p>` : ''}
    </section>
    <section class="sl-card"><h3>٢. مكانك</h3>
      <label class="sl-label" for="co">الدولة</label><select id="co" class="sl-select">${COUNTRIES.map(x => `<option value="${x.id}" ${x.id === cid ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
      <label class="sl-label" for="ci">${c.unit}</label><select id="ci" class="sl-select"><option value="">اختار ${c.unit}</option>${c.cities.map(x => `<option value="${esc(x.id)}" ${x.id === S.cityId ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
    </section>
    ${S.cityId && findCity(S.cityId) ? '<a class="sl-btn sl-btn-gold" href="#times" id="st">ابدأ التنبيهات</a>' : `<button type="button" class="sl-btn sl-btn-gold" disabled>اختار ${c.unit} الأول</button>`}</main>`;
    $('bn').onclick = async () => {
      unlock();
      if (typeof Notification === 'undefined') { msg = 'المتصفح ده مش بيدعم الإشعارات. التنبيه هيظهر على الصفحة مع الاهتزاز والأذان.'; return draw(); }
      try { const r = await Notification.requestPermission(); msg = r === 'denied' ? 'الإشعارات مرفوضة. افتح إعدادات المتصفح للموقع وفعّلها.' : ''; } catch { msg = 'المتصفح منع طلب الإشعارات.'; }
      draw();
    };
    $('bv').onclick = () => { unlock(); const ok = vib([300, 150, 300]); S._vok = ok; S.vibrate = ok; save(); msg = ok ? '' : 'الاهتزاز مش متاح على الجهاز أو المتصفح ده (آيفون مثلًا مش بيدعمه).'; draw(); };
    $('co').onchange = e => { cid = e.target.value; S.cityId = ''; save(); draw(); };
    $('ci').onchange = e => { S.cityId = e.target.value; save(); draw(); };
    if ($('st')) $('st').onclick = unlock;
  };
  draw();
}

function times() {
  const city = findCity(S.cityId);
  if (!city) { location.hash = '#setup'; return; }
  const co = countryOf(city.id);
  root.innerHTML = `<main class="sl-page"><p class="sl-where">${co.name} · ${city.name}</p><p class="sl-date" id="dt"></p>
  <section class="sl-next"><span>الصلاة الجاية</span><strong id="nn"></strong><em id="nt"></em><b class="sl-count" dir="ltr" id="nc"></b></section>
  <section class="sl-list" id="ls"></section>
  <section class="sl-card"><h3>إعدادات التنبيه</h3>
    <label class="sl-label" for="ld">ينبهني قبل الصلاة بـ</label>
    <select id="ld" class="sl-select">${[0, 5, 10, 15, 20, 30].map(m => `<option value="${m}" ${m === S.lead ? 'selected' : ''}>${m === 0 ? 'وقت الصلاة بس' : nf.format(m) + ' دقيقة'}</option>`).join('')}</select>
    <label class="sl-switch"><input type="checkbox" id="ad" ${S.adhan ? 'checked' : ''}> <span>شغّل الأذان وقت الصلاة</span></label>
    <label class="sl-switch"><input type="checkbox" id="vb" ${S.vibrate ? 'checked' : ''}> <span>اهتزاز مع التنبيه</span></label>
    <button type="button" class="sl-btn sl-small" id="tst">جرّب التنبيه الآن</button>
    <p class="sl-note">اترك الصفحة مفتوحة (ممكن في الخلفية) والشاشة هتفضل منوّرة.</p>
  </section>
  <p class="sl-warn"><strong>مهم:</strong> التنبيه والأذان بيشتغلوا طول ما الصفحة مفتوحة. لو قفلت المتصفح أو الموبايل نام تمامًا، المتصفح ممكن يوقف الصفحة ومش هيجيلك تنبيه.</p>
  <a class="sl-link" href="#setup">تغيير المكان أو الأذونات</a>
  <p class="sl-credit">أذان الحرم المكي: تسجيل Seyfula Islam، ويكيميديا كومنز، CC BY 3.0 (creativecommons.org/licenses/by/3.0). المواقيت بحساب الهيئة المصرية العامة للمساحة لمصر، وطرق معتمدة لباقي الدول. قد يختلف التوقيت دقيقة أو دقيقتين عن التقويم الرسمي.</p></main>`;
  $('ld').onchange = e => { S.lead = Number(e.target.value); save(); };
  $('ad').onchange = e => { S.adhan = e.target.checked; save(); };
  $('vb').onchange = e => { S.vibrate = e.target.checked; save(); };
  $('tst').onclick = () => { unlock(); fire({ id: 'test-' + Date.now(), title: 'تجربة التنبيه', body: 'كده التنبيه والاهتزاز والأذان شغالين', adhan: true }); };
  tick();
}

function tick() {
  const now = Date.now();
  const city = findCity(S.cityId);
  if (city) {
    // scheduler
    for (const off of [0, 1]) {
      const t = timesFor(city, now, off);
      const day = `${city.id}-${new Date(t.fajr).toISOString().slice(0, 10)}`;
      for (const k of PRAYERS) {
        const evs = [];
        if (S.lead > 0) evs.push([`${day}-${k}-pre`, t[k] - S.lead * 60000, false, `باقي ${nf.format(S.lead)} دقيقة على صلاة ${NAMES[k]}`]);
        evs.push([`${day}-${k}-at`, t[k], true, `حان الآن موعد صلاة ${NAMES[k]}`]);
        for (const [id, at, adhan, title] of evs) {
          const fk = 'f:' + id;
          if (now >= at && now - at < GRACE && !sessionStorageGet(fk)) { sessionStorageSet(fk); fire({ id, title, body: `${city.name} · ${fmtTime(t[k], city.tz)}`, adhan }); }
        }
      }
    }
    // view
    if ($('nn')) {
      const today = timesFor(city, now, 0), tom = timesFor(city, now, 1);
      const up = [...PRAYERS.map(k => ({ k, t: today[k] })), ...PRAYERS.map(k => ({ k, t: tom[k] }))].find(x => x.t > now);
      $('dt').textContent = fmtDate(now, city.tz);
      $('nn').textContent = NAMES[up.k]; $('nt').textContent = fmtTime(up.t, city.tz); $('nc').textContent = cd(up.t - now);
      $('ls').innerHTML = KEYS.map(k => `<div class="sl-row ${k !== 'sunrise' && up.k === k && up.t === today[k] ? 'sl-row-next' : ''} ${today[k] <= now ? 'sl-row-past' : ''}"><span>${NAMES[k]}${k === 'sunrise' ? ' <small>(بدون تنبيه)</small>' : ''}</span><b>${fmtTime(today[k], city.tz)}</b></div>`).join('');
    }
  }
}
const mem = new Set();
function sessionStorageGet(k) { try { return sessionStorage.getItem(k) || mem.has(k); } catch { return mem.has(k); } }
function sessionStorageSet(k) { mem.add(k); try { sessionStorage.setItem(k, '1'); } catch {} }

function route() {
  const h = location.hash.replace('#', '');
  if (h === 'setup') setup(); else if (h === 'times') times(); else home();
}
window.addEventListener('hashchange', route);
route();
setInterval(tick, 1000);
