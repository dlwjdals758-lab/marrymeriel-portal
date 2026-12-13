export const won = (n) => (n || 0).toLocaleString('ko-KR');

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const p2 = (n) => String(n).padStart(2, '0');

// 예: 12/20 (일) 12:30
export const fmtDate = (d) => {
  const t = new Date(d);
  return `${t.getMonth() + 1}/${t.getDate()} (${DAYS[t.getDay()]}) ${p2(t.getHours())}:${p2(t.getMinutes())}`;
};
export const fmtFull = (d) => {
  const t = new Date(d);
  return `${t.getFullYear()}.${p2(t.getMonth() + 1)}.${p2(t.getDate())} (${DAYS[t.getDay()]}) ${p2(t.getHours())}:${p2(t.getMinutes())}`;
};

export const dday = (d) => {
  const n = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  return n === 0 ? 'D-Day' : n > 0 ? `D-${n}` : `D+${-n}`;
};

// 필요 인원을 신랑측/신부측으로 나눔 (홀수면 신랑측이 1명 많음)
export const slotsOf = (n) => { const g = Math.ceil(n / 2); return { groom: g, bride: n - g }; };

export const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export const toUpperCodeInput = (value = '', maxLength = 30) =>
  value
    .replace(/\s+/g, '')
    .replace(/[a-z]/g, (ch) => ch.toUpperCase())
    .slice(0, maxLength);
