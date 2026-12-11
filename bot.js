const SUPABASE_URL = 'https://eqnupaydkmdblunthbhw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_z0kVEscai4RZrbXe0AcWpA_NBalyVoL';
const DISCORD_WEBHOOK_URL = 'วาง_ลิงก์_DISCORD_WEBHOOK_URL_ของคุณที่นี่';
const MENTION = '@everyone'; // หรือใส่ '' ถ้าไม่ต้องการแท็ก
const LEAD_MINUTES = 15;     // แจ้งเตือนล่วงหน้ากี่นาที

const THAI_WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const sentCache = new Set();

function getBangkokNow() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
}
function toISO(dt) {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
function extractTimes(str) {
  return [...String(str || '').matchAll(/(\d{1,2})[:.](\d{2})/g)].map(m => `${String(m[1]).padStart(2, '0')}:${m[2]}`);
}

async function checkAndNotify() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/fairy_schedule?id=eq.main&select=payload`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
    });
    const rows = await res.json();
    const data = rows?.[0]?.payload;
    if (!data?.days || !data?.subjects) return;

    const now = getBangkokNow();
    const todayIso = toISO(now);
    const nowMins = now.getHours() * 60 + now.getMinutes();

    let todayDay = null;
    if (data.weekStartDate && /^\d{4}-\d{2}-\d{2}$/.test(data.weekStartDate)) {
      const [y, m, d] = data.weekStartDate.split('-').map(Number);
      for (let i = 0; i < data.days.length; i++) {
        if (toISO(new Date(y, m - 1, d + i)) === todayIso) { todayDay = data.days[i]; break; }
      }
    }
    if (!todayDay) {
      const thaiDay = THAI_WEEKDAYS[now.getDay()];
      todayDay = data.days.find(d => d.name.includes(thaiDay));
    }
    if (!todayDay) return;

    for (const subj of data.subjects) {
      const slots = subj.schedule?.[todayDay.id] || [];
      for (const slot of slots) {
        if (slot.status === 'cancelled') continue;
        for (const tk of extractTimes(slot.time)) {
          const [hh, mm] = tk.split(':').map(Number);
          const diff = (hh * 60 + mm) - nowMins;
          const key = `${todayIso}|${subj.id}|${tk}`;
          if (diff >= 0 && diff <= LEAD_MINUTES && !sentCache.has(key)) {
            sentCache.add(key);
            const room = (slot.room || '').trim() || subj.room || '-';
            const teacher = (slot.teacher || '').trim() || subj.teacher || '';
            const topic = (slot.topic || '').trim();
            await fetch(DISCORD_WEBHOOK_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                username: 'Aethera Academy Bot',
                content: MENTION || undefined,
                embeds: [{
                  title: `⏰ ใกล้ถึงเวลาเรียนแล้ว! (อีก ${diff === 0 ? 'ไม่กี่นาที' : diff + ' นาที'})`,
                  description: `**${subj.name} ${subj.subname || ''}**${topic ? `\n📌 หัวข้อ: ${topic}` : ''}\n🕒 เวลา: **${tk} น.**\n📍 สถานที่: ${room}${teacher ? `\n👨‍🏫 ผู้สอน: ${teacher}` : ''}`,
                  color: slot.status === 'special' ? 15381256 : 3447003
                }]
              })
            });
            console.log(`ส่งเตือนแล้ว: ${subj.name} (${tk} น.)`);
          }
        }
      }
    }
  } catch (err) {
    console.error('Error:', err.message);
  }
}

console.log('🤖 Aethera Discord Reminder Bot เริ่มทำงานแล้ว (เช็คทุก 60 วินาที)...');
checkAndNotify();
setInterval(checkAndNotify, 60000);