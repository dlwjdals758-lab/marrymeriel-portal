import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth.jsx';
import { useRealtime } from '../lib/useRealtime';
import { fmtDate, sameDay } from '../lib/utils';
import { subscribeManagerPush } from '../lib/webPush';

const Row = ({ k, v }) => (<div className="flex justify-between text-sm"><span className="text-muted">{k}</span><b>{v}</b></div>);

export default function Manager() {
  const { me } = useAuth();
  const [open, setOpen] = useState([]);
  const [mine, setMine] = useState([]);
  const [pushBusy, setPushBusy] = useState(false);

  const load = useCallback(async () => {
    const [o, m] = await Promise.all([
      supabase.rpc('recruiting_events'),
      supabase.from('applications').select('*, events(*)').eq('manager_id', me.id),
    ]);
    setOpen(o.data || []); setMine(m.data || []);
  }, [me.id]);
  useEffect(() => { load(); }, [load]);
  useRealtime('applications', null, load);

  const apply = async (id) => { const { error } = await supabase.from('applications').insert({ event_id: id, manager_id: me.id }); if (error) alert(error.message); load(); };
  const cancel = async (id) => { if (confirm('신청을 취소할까요?')) { await supabase.from('applications').delete().eq('id', id); load(); } };

  const handlePushSubscribe = async () => {
    setPushBusy(true);
    try {
      const defaultName = me?.user_metadata?.name || me?.name || me?.email || '';
      const name = prompt('매니저 이름을 입력해 주세요 (예: 홍길동)', defaultName);
      if (name?.trim()) {
        await subscribeManagerPush(name.trim());
      }
    } finally {
      setPushBusy(false);
    }
  };

  const today = new Date().setHours(0, 0, 0, 0);
  const confirmed = mine.filter((a) => a.status === '배정' && new Date(a.events.event_date) >= today)
    .sort((a, b) => new Date(a.events.event_date) - new Date(b.events.event_date));
  // '내 근무 가능일' = 이미 확정된 다른 일정이 없는 날
  const free = (d) => !confirmed.some((a) => sameDay(a.events.event_date, d));

  return (
    <main className="max-w-md mx-auto px-4 py-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-extrabold">매니저 근무 신청</h1>
        <button
          type="button"
          className="btn !h-9 px-3 text-xs shrink-0"
          disabled={pushBusy}
          onClick={handlePushSubscribe}
        >
          {pushBusy ? '등록 중...' : '🔔 새 일정 알림 받기'}
        </button>
      </div>
      <h2 className="font-extrabold mt-1">모집 중인 행사</h2>
      {open.map((e) => {
        const my = mine.find((a) => a.event_id === e.id);
        const left = e.manager_needed - e.filled;
        return (
          <section key={e.id} className="card p-4 flex flex-col gap-1.5">
            <div className="flex justify-between items-center">
              <b className="text-[17px]">{fmtDate(e.event_date)} 예식</b>
              {my ? <span className="tag">{my.status === '배정' ? '배정 확정' : '신청 완료'}</span> : free(e.event_date) && <span className="tag tag-g">내 근무 가능일</span>}
            </div>
            <Row k="근무시간" v={e.work_start && e.work_end ? `${e.work_start} ~ ${e.work_end}` : '추후 안내'} />
            <Row k="웨딩홀" v={`${e.hall_name}${e.hall_area ? ' · ' + e.hall_area : ''}`} />
            <Row k="빈 자리" v={`${left}자리`} />
            <Row k="모집 마감" v={e.recruit_deadline ? fmtDate(e.recruit_deadline) : '별도 마감 없음'} />
            {my
              ? <button className="btn !h-12 mt-1.5" disabled={my.status === '배정'} onClick={() => cancel(my.id)}>신청 취소</button>
              : <button className="btn btn-p !h-12 mt-1.5" disabled={left <= 0} onClick={() => apply(e.id)}>{left <= 0 ? '마감되었어요' : '근무 신청'}</button>}
          </section>
        );
      })}
      {open.length === 0 && <p className="card p-6 text-center text-muted">지금 모집 중인 행사가 없어요.</p>}

      <h2 className="font-extrabold mt-3">내 확정 일정</h2>
      {confirmed.map((a) => (
        <section key={a.id} className="card !border-2 !border-brown p-4 flex flex-col gap-1.5">
          <div className="flex justify-between items-center"><b className="text-[17px]">{fmtDate(a.events.event_date)}</b><span className="tag">{a.side}</span></div>
          <Row k="웨딩홀" v={a.events.hall_name} />
          <Link to={`/staff/${a.event_id}`} className="btn btn-p !h-12 mt-1.5 flex items-center justify-center">현장 축의대 입력 열기</Link>
        </section>
      ))}
      {confirmed.length === 0 && <p className="card p-6 text-center text-muted">확정된 일정이 없어요.</p>}
    </main>
  );
}