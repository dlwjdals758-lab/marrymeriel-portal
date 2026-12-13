import { supabase } from './supabase';

const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

// 행사 전체 축의금·식권 내역을 엑셀에서 열리는 CSV 로 내려받기
export async function exportGifts(ev) {
  const { data, error } = await supabase.from('gifts').select('*').eq('event_id', ev.id).order('seq');
  if (error) return alert('내려받기 실패: ' + error.message);
  const sum = (k) => data.reduce((s, g) => s + (g[k] || 0), 0);
  const rows = [
    ['No', '구분', '이름', '금액', '일반식권', '어린이식권', '메모', '입력시각'],
    ...data.map((g) => [g.seq, g.kind, g.guest_name, g.amount, g.meal_adult, g.meal_child, g.memo, new Date(g.created_at).toLocaleString('ko-KR')]),
    [],
    ['합계', `${data.length}건`, '', sum('amount'), sum('meal_adult'), sum('meal_child'), '', ''],
  ];
  const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `축의금_${ev.groom_name}_${ev.bride_name}_${ev.event_date.slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
