// Prayer time calculation (standard solar position method, same maths as PrayTimes.org).
const R = Math.PI / 180;
const sin = (d) => Math.sin(d * R), cos = (d) => Math.cos(d * R), tan = (d) => Math.tan(d * R);
const acos = (x) => Math.acos(Math.max(-1, Math.min(1, x))) / R;
const fixH = (h) => ((h % 24) + 24) % 24;
const fixA = (a) => ((a % 360) + 360) % 360;
function julian(y, m, d) {
    if (m <= 2) {
        y -= 1;
        m += 12;
    }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}
function sunPos(jd) {
    const D = jd - 2451545.0;
    const g = fixA(357.529 + 0.98560028 * D), q = fixA(280.459 + 0.98564736 * D);
    const L = fixA(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
    const e = 23.439 - 0.00000036 * D;
    const RA = fixH(Math.atan2(cos(e) * sin(L), cos(L)) / R / 15);
    return { decl: Math.asin(sin(e) * sin(L)) / R, eq: q / 15 - RA };
}
export const METHODS = {
    egypt: { fajr: 19.5, isha: 17.5 },
    mwl: { fajr: 18, isha: 17 },
    makkah: { fajr: 18.5, ishaMin: 90 },
    gulf: { fajr: 19.5, ishaMin: 90 },
    kuwait: { fajr: 18, isha: 17.5 },
    qatar: { fajr: 18, ishaMin: 90 },
    uae: { fajr: 18.2, isha: 18.2 },
    tunisia: { fajr: 18, isha: 18 },
    algeria: { fajr: 18, isha: 17 },
    morocco: { fajr: 19, isha: 17 },
};
export const KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
export function computeDay(lat, lng, y, m, d, method) {
    const jd = julian(y, m, d) - lng / 360;
    const mid = (t) => fixH(12 - sunPos(jd + t / 24).eq);
    const ang = (depr, t, ccw) => {
        const D = sunPos(jd + t / 24).decl;
        const v = acos((-sin(depr) - sin(D) * sin(lat)) / (cos(D) * cos(lat))) / 15;
        return mid(t) + (ccw ? -v : v);
    };
    const asr = (t) => {
        const D = sunPos(jd + t / 24).decl;
        const depr = -(Math.atan(1 / (1 + tan(Math.abs(lat - D)))) / R);
        return ang(depr, t, false);
    };
    let T = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
    for (let i = 0; i < 3; i++) {
        const maghrib = ang(0.833, T.maghrib, false);
        T = {
            fajr: ang(method.fajr, T.fajr, true),
            sunrise: ang(0.833, T.sunrise, true),
            dhuhr: mid(T.dhuhr),
            asr: asr(T.asr),
            maghrib,
            isha: method.ishaMin ? maghrib + method.ishaMin / 60 : ang(method.isha, T.isha, false),
        };
    }
    const out = {};
    for (const k of KEYS)
        out[k] = Date.UTC(y, m - 1, d) + (T[k] - lng / 15) * 3600000;
    // Dhuhr: +1 minute safety after the sun passes the meridian, Maghrib: +1 minute after sunset
    out.dhuhr += 60000;
    out.maghrib += 60000;
    for (const k of KEYS)
        out[k] = Math.round(out[k] / 60000) * 60000;
    return out;
}
export function civilDate(ms, tz) {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
    const g = (t) => Number(p.find(x => x.type === t).value);
    return { y: g('year'), m: g('month'), d: g('day') };
}
export function timesFor(city, ms, offsetDays = 0) {
    const { y, m, d } = civilDate(ms, city.tz);
    const base = new Date(Date.UTC(y, m - 1, d + offsetDays));
    return computeDay(city.lat, city.lng, base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), METHODS[city.method]);
}
const c = (country, name, lat, lng, tz, method) => ({ id: `${country}:${name}`, name, lat, lng, tz, method });
const E = (n, la, lo) => c('eg', n, la, lo, 'Africa/Cairo', 'egypt');
export const COUNTRIES = [
    { id: 'eg', name: 'مصر', unit: 'المحافظة', cities: [
            E('القاهرة', 30.0444, 31.2357), E('الجيزة', 30.0131, 31.2089), E('الإسكندرية', 31.2001, 29.9187), E('القليوبية', 30.466, 31.1848),
            E('الشرقية', 30.5877, 31.502), E('الدقهلية', 31.0409, 31.3785), E('الغربية', 30.7865, 31.0004), E('المنوفية', 30.5972, 30.9876),
            E('البحيرة', 31.0341, 30.4682), E('كفر الشيخ', 31.1107, 30.9388), E('دمياط', 31.4165, 31.8133), E('بورسعيد', 31.2653, 32.3019),
            E('الإسماعيلية', 30.5965, 32.2715), E('السويس', 29.9668, 32.5498), E('شمال سيناء', 31.1316, 33.7984), E('جنوب سيناء', 28.241, 33.6221),
            E('بني سويف', 29.0661, 31.0994), E('الفيوم', 29.3084, 30.8428), E('المنيا', 28.1099, 30.7503), E('أسيوط', 27.1809, 31.1837),
            E('سوهاج', 26.5591, 31.6948), E('قنا', 26.1551, 32.716), E('الأقصر', 25.6872, 32.6396), E('أسوان', 24.0889, 32.8998),
            E('البحر الأحمر', 27.2579, 33.8116), E('الوادي الجديد', 25.439, 30.5586), E('مطروح', 31.3543, 27.2373),
        ] },
    { id: 'sa', name: 'السعودية', unit: 'المدينة', cities: [
            c('sa', 'الرياض', 24.7136, 46.6753, 'Asia/Riyadh', 'makkah'), c('sa', 'مكة المكرمة', 21.3891, 39.8579, 'Asia/Riyadh', 'makkah'),
            c('sa', 'المدينة المنورة', 24.471, 39.612, 'Asia/Riyadh', 'makkah'), c('sa', 'جدة', 21.4858, 39.1925, 'Asia/Riyadh', 'makkah'),
            c('sa', 'الدمام', 26.4207, 50.0888, 'Asia/Riyadh', 'makkah'), c('sa', 'أبها', 18.2164, 42.5053, 'Asia/Riyadh', 'makkah'),
            c('sa', 'تبوك', 28.3835, 36.5662, 'Asia/Riyadh', 'makkah'),
        ] },
    { id: 'ae', name: 'الإمارات', unit: 'الإمارة', cities: [
            c('ae', 'أبوظبي', 24.4539, 54.3773, 'Asia/Dubai', 'uae'), c('ae', 'دبي', 25.2048, 55.2708, 'Asia/Dubai', 'uae'), c('ae', 'الشارقة', 25.3463, 55.4209, 'Asia/Dubai', 'uae'),
        ] },
    { id: 'kw', name: 'الكويت', unit: 'المدينة', cities: [c('kw', 'مدينة الكويت', 29.3759, 47.9774, 'Asia/Kuwait', 'kuwait')] },
    { id: 'qa', name: 'قطر', unit: 'المدينة', cities: [c('qa', 'الدوحة', 25.2854, 51.531, 'Asia/Qatar', 'qatar')] },
    { id: 'bh', name: 'البحرين', unit: 'المدينة', cities: [c('bh', 'المنامة', 26.2285, 50.586, 'Asia/Bahrain', 'gulf')] },
    { id: 'om', name: 'عُمان', unit: 'المدينة', cities: [c('om', 'مسقط', 23.588, 58.3829, 'Asia/Muscat', 'gulf')] },
    { id: 'jo', name: 'الأردن', unit: 'المدينة', cities: [
            c('jo', 'عمّان', 31.9454, 35.9284, 'Asia/Amman', 'mwl'), c('jo', 'إربد', 32.5556, 35.85, 'Asia/Amman', 'mwl'), c('jo', 'العقبة', 29.5321, 35.0063, 'Asia/Amman', 'mwl'),
        ] },
    { id: 'ps', name: 'فلسطين', unit: 'المدينة', cities: [
            c('ps', 'القدس', 31.7683, 35.2137, 'Asia/Hebron', 'mwl'), c('ps', 'غزة', 31.5017, 34.4668, 'Asia/Gaza', 'mwl'), c('ps', 'رام الله', 31.9038, 35.2034, 'Asia/Hebron', 'mwl'),
        ] },
    { id: 'lb', name: 'لبنان', unit: 'المدينة', cities: [c('lb', 'بيروت', 33.8938, 35.5018, 'Asia/Beirut', 'mwl'), c('lb', 'طرابلس', 34.4367, 35.8497, 'Asia/Beirut', 'mwl')] },
    { id: 'sy', name: 'سوريا', unit: 'المدينة', cities: [c('sy', 'دمشق', 33.5138, 36.2765, 'Asia/Damascus', 'mwl'), c('sy', 'حلب', 36.2021, 37.1343, 'Asia/Damascus', 'mwl')] },
    { id: 'iq', name: 'العراق', unit: 'المحافظة', cities: [
            c('iq', 'بغداد', 33.3152, 44.3661, 'Asia/Baghdad', 'mwl'), c('iq', 'البصرة', 30.5085, 47.7835, 'Asia/Baghdad', 'mwl'),
            c('iq', 'أربيل', 36.1911, 44.0091, 'Asia/Baghdad', 'mwl'), c('iq', 'الموصل', 36.335, 43.1189, 'Asia/Baghdad', 'mwl'),
        ] },
    { id: 'ye', name: 'اليمن', unit: 'المدينة', cities: [c('ye', 'صنعاء', 15.3694, 44.191, 'Asia/Aden', 'gulf'), c('ye', 'عدن', 12.7855, 45.0187, 'Asia/Aden', 'gulf')] },
    { id: 'ly', name: 'ليبيا', unit: 'المدينة', cities: [c('ly', 'طرابلس', 32.8872, 13.1913, 'Africa/Tripoli', 'mwl'), c('ly', 'بنغازي', 32.1167, 20.0667, 'Africa/Tripoli', 'mwl')] },
    { id: 'sd', name: 'السودان', unit: 'المدينة', cities: [c('sd', 'الخرطوم', 15.5007, 32.5599, 'Africa/Khartoum', 'mwl')] },
    { id: 'tn', name: 'تونس', unit: 'المدينة', cities: [c('tn', 'تونس', 36.8065, 10.1815, 'Africa/Tunis', 'tunisia'), c('tn', 'صفاقس', 34.7406, 10.7603, 'Africa/Tunis', 'tunisia')] },
    { id: 'dz', name: 'الجزائر', unit: 'المدينة', cities: [
            c('dz', 'الجزائر', 36.7538, 3.0588, 'Africa/Algiers', 'algeria'), c('dz', 'وهران', 35.6971, -0.6308, 'Africa/Algiers', 'algeria'), c('dz', 'قسنطينة', 36.365, 6.6147, 'Africa/Algiers', 'algeria'),
        ] },
    { id: 'ma', name: 'المغرب', unit: 'المدينة', cities: [
            c('ma', 'الرباط', 34.0209, -6.8416, 'Africa/Casablanca', 'morocco'), c('ma', 'الدار البيضاء', 33.5731, -7.5898, 'Africa/Casablanca', 'morocco'),
            c('ma', 'مراكش', 31.6295, -7.9811, 'Africa/Casablanca', 'morocco'), c('ma', 'فاس', 34.0331, -5.0003, 'Africa/Casablanca', 'morocco'),
        ] },
];
