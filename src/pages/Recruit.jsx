import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../lib/useRealtime';
import { exportGifts } from '../lib/csv';
import { fmtDate, slotsOf } from '../lib/utils';

export default function Recruit() {
  const [events, setEvents] = useState([]);
  const [apps, setApps] = useState([]);
  const [counts, setCounts] = useState({});
  const [sel, setSel] = useState(null);

  const load = useCallback(async () => {
    const since = new Date(); since.setMonth(since.getMonth() - 6);
    const [e, a, c] = await Promise.all([
      supabase.from('events').select('*').neq('status', '취소').order('event_date'),
      supabase.from('applications').select('*, managers(name, phone)').order('created_at'),
      supabase.from('applications').select('manager_id, events!inner(event_date)').eq('status', '배정')
        .gte('events.event_date', since.toISOString()).lte('events.event_date', new Date().toISOString()),
    ]);
    setEvents(e.data || []); setApps(a.data || []);
    const cnt = {};
    (c.data || []).forEach((r) => { cnt[r.manager_id] = (cnt[r.manager_id] || 0) + 1; });
    setCounts(cnt);
    setSel((s) => s || e.data?.[0]?.id || null);
  }, []);
  useEffect(() => { load(); }, [load]);
  useRealtime('applications', null, load);
  useRealtime('events', null, load);

  const ev = events.find((e) => e.id === sel);
  const assigned = (id, side) => apps.filter((a) => a.event_id === id && a.status === '배정' && (!side || a.side === side));
  const setRecruit = async (e, recruit_status) => { await supabase.from('events').update({ recruit_status }).eq('id', e.id); load(); };
  const assign = async (a, side) => { await supabase.from('applications').update({ status: '배정', side }).eq('id', a.id); load(); };
  const undo = async (a) => { await supabase.from('applications').update({ status: '지원', side: null }).eq('id', a.id); load(); };
  const isPast = (e) => new Date(e.event_date) < new Date() || e.status === '완료';

  const slots = ev ? slotsOf(ev.manager_needed) : { groom: 0, bride: 0 };
  const gIn = ev ? assigned(ev.id, '신랑측') : [], bIn = ev ? assigned(ev.id, '신부측') : [];
  const empty = ev ? ev.manager_needed - gIn.length - bIn.length : 0;
  const applicants = ev ? apps.filter((a) => a.event_id === ev.id) : [];

  return (
    <main className="max-w-[1400px] mx-auto p-4 flex flex-col gap-4">
      <div className="card px-6 py-4"><h1 className="text-2xl font-extrabold">매니저 모집·배정</h1><p className="text-sm text-muted">모집 중 {events.filter((e) => e.recruit_status === '모집중').length}건</p></div>

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <div className="lg:w-[380px] w-full flex flex-col gap-2.5">
          {events.map((e) => {
            const g = assigned(e.id, '신랑측').length, b = assigned(e.id, '신부측').length, s = slotsOf(e.manager_needed);
            return (
              <div key={e.id} onClick={() => setSel(e.id)} className={`card p-3.5 flex flex-col gap-1.5 cursor-pointer ${sel === e.id ? '!border-2 !border-brown' : ''}`}>
                <div className="flex justify-between items-center">
                  <b>{fmtDate(e.event_date)}</b>
                  <span className={`tag ${e.recruit_status === '모집중' ? 'tag-g' : ''}`}>{isPast(e) ? '행사 종료' : e.recruit_status === '모집전' ? '모집 전' : e.recruit_status}</span>
                </div>
                <div><b>{e.groom_name} ♥ {e.bride_name}</b> <span className="text-sm text-muted">{e.hall_name}</span></div>
                <div className="flex justify-between items-center mt-1">
                  <span className="text-sm text-muted">신랑측 {g}/{s.groom} · 신부측 {b}/{s.bride}</span>
                  {isPast(e)
                    ? <button className="btn" onClick={(x) => { x.stopPropagation(); exportGifts(e); }}>CSV 다운로드</button>
                    : e.recruit_status === '모집중'
                      ? <button className="btn btn-p" onClick={(x) => { x.stopPropagation(); setRecruit(e, '마감'); }}>모집 마감</button>
                      : <button className="btn" onClick={(x) => { x.stopPropagation(); setRecruit(e, '모집중'); }}>{e.recruit_status === '마감' ? '모집 다시 열기' : '매니저 모집 올리기'}</button>}
                </div>
              </div>
            );
          })}
          {events.length === 0 && <p className="card p-6 text-center text-muted">등록된 예약이 없어요.</p>}
        </div>

        {ev && (
          <div className="flex-1 min-w-0 w-full flex flex-col gap-4">
            <section className="card p-5 flex flex-col gap-3.5">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <div>
                  <h2 className="text-xl font-extrabold">{ev.groom_name} ♥ {ev.bride_name} <span className={`tag align-middle ${ev.recruit_status === '모집중' ? 'tag-g' : ''}`}>{ev.recruit_status === '모집전' ? '모집 전' : ev.recruit_status}</span></h2>
                  <p className="text-sm text-muted mt-0.5">{fmtDate(ev.event_date)} · {ev.hall_name}</p>
                </div>
                {!isPast(ev) && (ev.recruit_status === '모집중'
                  ? <button className="btn btn-p !h-12" onClick={() => setRecruit(ev, '마감')}>모집 마감</button>
                  : <button className="btn btn-p !h-12" onClick={() => setRecruit(ev, '모집중')}>매니저 모집 올리기</button>)}
              </div>
              <div className="flex gap-3">
                <div className="flex-1 bg-sand rounded-xl p-3"><div className="text-[13px] text-muted">신랑측</div><div className="text-[22px] font-extrabold">{gIn.length} / {slots.groom}명</div><div className="text-[13px] text-muted">{gIn.map((a) => a.managers?.name).join(', ') || '배정 필요'}</div></div>
                <div className="flex-1 bg-sand rounded-xl p-3"><div className="text-[13px] text-muted">신부측</div><div className="text-[22px] font-extrabold">{bIn.length} / {slots.bride}명</div><div className="text-[13px] text-muted">{bIn.map((a) => a.managers?.name).join(', ') || '배정 필요'}</div></div>
                <div className="flex-1 bg-brown text-white rounded-xl p-3"><div className="text-[13px] text-sand">빈 자리</div><div className="text-[22px] font-extrabold">{empty}자리</div><div className="text-[13px] text-sand">필요 {ev.manager_needed}명</div></div>
              </div>
            </section>

            <section className="card overflow-hidden">
              <h3 className="px-4 py-4 text-lg font-extrabold">지원자 {applicants.length}명</h3>
              <div className="grid grid-cols-[1.2fr_1fr_1fr_2fr] gap-3 px-4 py-2.5 bg-sand text-[13px] font-bold text-[#5E4B3A]"><span>이름</span><span>연락처</span><span>최근 6개월 근무</span><span className="text-right">배정</span></div>
              {applicants.map((a) => {
                const done = a.status === '배정';
                const n = counts[a.manager_id] || 0;
                return (
                  <div key={a.id} className="grid grid-cols-[1.2fr_1fr_1fr_2fr] gap-3 px-4 min-h-[68px] items-center border-b border-[#EFE6D8]">
                    <b>{a.managers?.name} {done && <span className="tag">{a.side} 확정</span>} {!done && n === 0 && <span className="tag tag-w">신규</span>}</b>
                    <span>{a.managers?.phone}</span>
                    <span>{n}회</span>
                    <span className="flex gap-2 justify-end flex-wrap">
                      {done ? <button className="btn" onClick={() => undo(a)}>배정 취소</button> : (<>
                        <button className="btn" disabled={gIn.length >= slots.groom} onClick={() => assign(a, '신랑측')}>+ 신랑측에 배정</button>
                        <button className="btn btn-p" disabled={bIn.length >= slots.bride} onClick={() => assign(a, '신부측')}>+ 신부측에 배정</button>
                      </>)}
                    </span>
                  </div>
                );
              })}
              {applicants.length === 0 && <p className="p-8 text-center text-muted">아직 지원자가 없어요.</p>}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
