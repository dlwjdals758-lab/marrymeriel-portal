import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../lib/useRealtime';
import { fmtDate, sameDay, toUpperCodeInput } from '../lib/utils';

const STATUS = ['상담중', '예약확정', '완료', '취소'];
const HOST_SIDE = ['한측', '양측'];
const init = {
  date: '',
  time: '12:00',
  hall: '',
  area: '',
  groom: '',
  bride: '',
  pairCode: '',
  hostSide: '양측',
  groomLiveUrl: '',
  brideLiveUrl: '',
  need: 2,
  status: '예약확정',
  ws: '',
  we: '',
  deadline: '',
};
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

function toDateInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toTimeInput(iso, fallback = '12:00') {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toDatetimeLocal(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function EventCard({ e, onOpenCodeModal, onOpenManageModal }) {
  const wait = e.status === '상담중';
  const hostSide = e.host_side || '양측';

  return (
    <div className="card px-4 py-3 flex flex-col gap-2">
      <div className="flex items-center gap-3 flex-wrap">
        <b className="w-48 shrink-0">
          {fmtDate(e.event_date)} <span className="font-semibold text-muted">({hostSide})</span>
        </b>
        <div className="flex-1 min-w-[200px] flex items-center gap-2 flex-wrap">
          <Link to={`/staff/${e.id}`} className="text-[17px] font-extrabold hover:underline">
            {e.groom_name} ♥ {e.bride_name}
          </Link>
          <span className="text-sm text-muted">{e.hall_name}</span>
          {e.must_change_code === false && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-stone-200 text-stone-700">
              공유비번 설정됨
            </span>
          )}
        </div>
        {(e.groom_live_url || e.bride_live_url) && (
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
            Live {e.groom_live_url ? '🤵' : ''}{e.bride_live_url ? '👰‍♀️' : ''}
          </span>
        )}
        <span className="text-sm">매니저 {e.manager_needed}명</span>
        <span className={`tag ${wait ? 'tag-w' : ''}`}>{e.status}</span>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`font-extrabold text-lg tracking-[0.2em] bg-sand px-3.5 py-2 rounded-xl ${e.code_active ? '' : 'opacity-50'}`}>
          {e.pair_code}
        </span>
        <button type="button" className="btn" onClick={() => onOpenCodeModal(e)}>코드·비번 관리</button>
        <button type="button" className="btn" onClick={() => onOpenManageModal(e)}>수정</button>
        <span className="flex-1" />
        <Link className="btn btn-p flex items-center" to={`/c/${e.pair_code}`} target="_blank">신랑·신부 화면</Link>
      </div>
    </div>
  );
}

export default function Admin() {
  const [events, setEvents] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [view, setView] = useState('list');
  const [filter, setFilter] = useState('전체');
  const [form, setForm] = useState(init);

  const [editing, setEditing] = useState(null);
  const [editInitialCode, setEditInitialCode] = useState('');
  const [resetShareCode, setResetShareCode] = useState('');
  const [forceChangeOnReset, setForceChangeOnReset] = useState(false);
  const [savingCode, setSavingCode] = useState(false);

  const [managingEvent, setManagingEvent] = useState(null);
  const [manageForm, setManageForm] = useState(null);
  const [savingManage, setSavingManage] = useState(false);
  const [deletingManage, setDeletingManage] = useState(false);

  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [picked, setPicked] = useState(new Date());

  const load = useCallback(async () => {
    const { data: evData } = await supabase.from('events').select('*').order('event_date');
    setEvents(evData || []);

    const { data: pfData, error: pfErr } = await supabase
      .from('profiles')
      .select('id, name, email, role, status, created_at')
      .order('created_at', { ascending: false });

    if (!pfErr) {
      setProfiles(pfData || []);
      return;
    }

    const { data: fallbackPf } = await supabase
      .from('profiles')
      .select('id, name, role, status, created_at')
      .order('created_at', { ascending: false });
    setProfiles(fallbackPf || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  useRealtime('events', null, load);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const nConfirm = events.filter((e) => e.status === '예약확정').length;
  const nWait = events.filter((e) => e.status === '상담중').length;
  const pendingProfiles = profiles.filter((p) => p.status === 'pending');
  const shown = events.filter((e) => filter === '전체' || (filter === '확정' && e.status === '예약확정') || (filter === '대기' && e.status === '상담중'));

  const updateProfileStatus = async (userId, nextStatus) => {
    const { error } = await supabase.from('profiles').update({ status: nextStatus }).eq('id', userId);
    if (error) return alert('상태 변경 실패: ' + error.message);
    load();
  };

  async function add(e) {
    e.preventDefault();
    if (!form.date || !form.hall.trim() || !form.groom.trim() || !form.bride.trim()) {
      return alert('날짜, 웨딩홀, 신랑·신부 이름을 입력해 주세요.');
    }
    const code = toUpperCodeInput(form.pairCode, 20);
    if (!code) {
      return alert('고객 짝꿍코드(초기 로그인 코드)를 입력해 주세요.');
    }

    const { error } = await supabase.from('events').insert({
      event_date: new Date(`${form.date}T${form.time}`).toISOString(),
      hall_name: form.hall.trim(),
      hall_area: form.area.trim() || null,
      groom_name: form.groom.trim(),
      bride_name: form.bride.trim(),
      pair_code: code,
      host_side: form.hostSide,
      groom_live_url: form.groomLiveUrl.trim() || null,
      bride_live_url: form.brideLiveUrl.trim() || null,
      code_active: true,
      manager_needed: form.need,
      status: form.status,
      work_start: form.ws || null,
      work_end: form.we || null,
      recruit_deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
    });
    if (error) {
      return alert(error.code === '23505' ? '이미 사용 중인 짝꿍코드입니다.' : '등록 실패: ' + error.message);
    }
    setForm(init);
    load();
  }

  const openCodeModal = (ev) => {
    setEditing(ev);
    setEditInitialCode(toUpperCodeInput(ev.pair_code || '', 20));
    setResetShareCode('');
    setForceChangeOnReset(false);
  };

  const openManageModal = (ev) => {
    setManagingEvent(ev);
    setManageForm({
      date: toDateInput(ev.event_date),
      time: toTimeInput(ev.event_date, '12:00'),
      hall: ev.hall_name || '',
      area: ev.hall_area || '',
      groom: ev.groom_name || '',
      bride: ev.bride_name || '',
      hostSide: ev.host_side || '양측',
      groomLiveUrl: ev.groom_live_url || '',
      brideLiveUrl: ev.bride_live_url || '',
      need: ev.manager_needed ?? 2,
      status: ev.status || '예약확정',
      ws: ev.work_start || '',
      we: ev.work_end || '',
      deadline: toDatetimeLocal(ev.recruit_deadline),
    });
  };

  const saveManageModal = async (e) => {
    e.preventDefault();
    if (!managingEvent || !manageForm) return;
    if (!manageForm.date || !manageForm.hall.trim() || !manageForm.groom.trim() || !manageForm.bride.trim()) {
      return alert('날짜, 웨딩홀, 신랑·신부 이름을 입력해 주세요.');
    }

    setSavingManage(true);
    try {
      const { error } = await supabase
        .from('events')
        .update({
          event_date: new Date(`${manageForm.date}T${manageForm.time || '12:00'}`).toISOString(),
          hall_name: manageForm.hall.trim(),
          hall_area: manageForm.area.trim() || null,
          groom_name: manageForm.groom.trim(),
          bride_name: manageForm.bride.trim(),
          host_side: manageForm.hostSide,
          groom_live_url: manageForm.groomLiveUrl.trim() || null,
          bride_live_url: manageForm.brideLiveUrl.trim() || null,
          manager_needed: Number(manageForm.need) || 1,
          status: manageForm.status,
          work_start: manageForm.ws || null,
          work_end: manageForm.we || null,
          recruit_deadline: manageForm.deadline ? new Date(manageForm.deadline).toISOString() : null,
        })
        .eq('id', managingEvent.id);

      if (error) return alert('일정·라이브 저장 실패: ' + error.message);
      setManagingEvent(null);
      setManageForm(null);
      load();
    } finally {
      setSavingManage(false);
    }
  };

  const deleteEvent = async (ev) => {
    const ok = window.confirm(
      `${ev.groom_name || '신랑'} ♥ ${ev.bride_name || '신부'} 예식 일정을 삭제할까요?\n연결된 축의금 기록도 함께 삭제될 수 있습니다.`
    );
    if (!ok) return;

    setDeletingManage(true);
    try {
      const { error } = await supabase.from('events').delete().eq('id', ev.id);
      if (error) return alert('예식 삭제 실패: ' + error.message);
      if (managingEvent?.id === ev.id) {
        setManagingEvent(null);
        setManageForm(null);
      }
      load();
    } finally {
      setDeletingManage(false);
    }
  };

  const saveCodeModal = async (e) => {
    e.preventDefault();
    if (!editing) return;
    const nextInitial = toUpperCodeInput(editInitialCode, 20);
    const nextShare = toUpperCodeInput(resetShareCode, 30);
    if (!nextInitial) return alert('짝꿍코드를 입력해 주세요.');
    if (nextShare && nextShare.length < 4) return alert('새 공유 비번은 4자 이상 입력해 주세요.');

    setSavingCode(true);
    try {
      const { error: updErr } = await supabase.from('events').update({ pair_code: nextInitial }).eq('id', editing.id);
      if (updErr) {
        return alert(updErr.code === '23505' ? '이미 사용 중인 짝꿍코드입니다.' : '수정 실패: ' + updErr.message);
      }
      if (nextShare || forceChangeOnReset) {
        const { error: rpcErr } = await supabase.rpc('set_couple_access_codes', {
          p_event_id: editing.id,
          p_initial_code: nextInitial,
          p_share_code: nextShare || null,
          p_force_change: forceChangeOnReset,
        });
        if (rpcErr) return alert('공유 비번 재설정 실패: ' + rpcErr.message);
      }
      setEditing(null);
      load();
    } finally {
      setSavingCode(false);
    }
  };

  const y = month.getFullYear(), m = month.getMonth();
  const cells = [...Array(month.getDay()).fill(null), ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => new Date(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  const onDay = (d) => shown.filter((e) => sameDay(e.event_date, d));

  return (
    <main className="max-w-[1400px] mx-auto p-4 flex flex-col gap-4">
      <div className="card px-6 py-4 flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">예약현황 관리</h1>
          <p className="text-sm text-muted">전체 {events.length}건 · 승인 대기 {pendingProfiles.length}명</p>
        </div>
        <div className="flex gap-1.5 bg-sand p-1.5 rounded-2xl w-60">
          {[['list', '리스트'], ['cal', '캘린더']].map(([k, t]) => (
            <button key={k} onClick={() => setView(k)} className={`flex-1 h-11 rounded-xl font-bold ${view === k ? 'bg-brown text-white' : 'text-[#5E4B3A]'}`}>{t}</button>
          ))}
        </div>
      </div>

      {pendingProfiles.length > 0 && (
        <section className="card p-4 flex flex-col gap-2.5">
          <h2 className="text-base font-extrabold">매니저 가입 승인 대기 ({pendingProfiles.length}명)</h2>
          {pendingProfiles.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 flex-wrap bg-sand/70 px-4 py-2.5 rounded-xl">
              <div className="text-sm">
                <b>{p.name || '이름 미입력'}</b> <span className="text-muted">({p.email || p.id.slice(0, 8)})</span>
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn btn-p !h-9 px-3 text-xs" onClick={() => updateProfileStatus(p.id, 'approved')}>승인</button>
                <button type="button" className="btn !h-9 px-3 text-xs text-red-700 border-red-200" onClick={() => updateProfileStatus(p.id, 'rejected')}>거절</button>
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <form onSubmit={add} className="card p-5 lg:w-[360px] w-full flex flex-col gap-3">
          <h2 className="text-lg font-extrabold">새 예약 등록</h2>
          <div className="flex gap-2">
            <div className="flex-[3]"><label className="lbl">예식 날짜</label><input type="date" className="inp" value={form.date} onChange={(e) => set('date', e.target.value)} /></div>
            <div className="flex-[2]"><label className="lbl">시간</label><input type="time" className="inp" value={form.time} onChange={(e) => set('time', e.target.value)} /></div>
          </div>
          <div><label className="lbl">웨딩홀명</label><input className="inp" value={form.hall} onChange={(e) => set('hall', e.target.value)} placeholder="예: 더채플앳청담" /></div>
          <div><label className="lbl">웨딩홀 지역 (선택)</label><input className="inp" value={form.area} onChange={(e) => set('area', e.target.value)} placeholder="예: 서울 강남구" /></div>
          <div className="flex gap-2">
            <div className="flex-1"><label className="lbl">신랑 이름</label><input className="inp" value={form.groom} onChange={(e) => set('groom', e.target.value)} /></div>
            <div className="flex-1"><label className="lbl">신부 이름</label><input className="inp" value={form.bride} onChange={(e) => set('bride', e.target.value)} /></div>
          </div>
          <div>
            <div className="lbl">진행 구분</div>
            <div className="flex gap-1.5">
              {HOST_SIDE.map((side) => (
                <button
                  type="button"
                  key={side}
                  className={`chip !text-[15px] ${form.hostSide === side ? 'chip-on' : ''}`}
                  onClick={() => set('hostSide', side)}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="lbl">짝꿍코드 (고객 최초 로그인 코드)</label>
            <input
              className="inp"
              value={form.pairCode}
              onChange={(e) => set('pairCode', toUpperCodeInput(e.target.value, 20))}
              placeholder="예: 김민수1234"
            />
          </div>
          <div>
            <label className="lbl">신랑측 유튜브 라이브 링크 (선택)</label>
            <input
              type="url"
              className="inp"
              value={form.groomLiveUrl}
              onChange={(e) => set('groomLiveUrl', e.target.value)}
              placeholder="https://youtube.com/live/..."
            />
          </div>
          <div>
            <label className="lbl">신부측 유튜브 라이브 링크 (선택)</label>
            <input
              type="url"
              className="inp"
              value={form.brideLiveUrl}
              onChange={(e) => set('brideLiveUrl', e.target.value)}
              placeholder="https://youtube.com/live/..."
            />
          </div>
          <div>
            <div className="lbl">필요 매니저 인원</div>
            <div className="flex items-center gap-4">
              <button type="button" className="chip !flex-none w-12 text-2xl" aria-label="인원 빼기" onClick={() => set('need', Math.max(1, form.need - 1))}>−</button>
              <b className="text-2xl w-14 text-center">{form.need}명</b>
              <button type="button" className="chip !flex-none w-12 text-2xl" aria-label="인원 더하기" onClick={() => set('need', Math.min(10, form.need + 1))}>+</button>
            </div>
          </div>
          <div>
            <div className="lbl">예약 상태</div>
            <div className="flex gap-1.5">{STATUS.map((s) => <button type="button" key={s} className={`chip !text-[15px] ${form.status === s ? 'chip-on' : ''}`} onClick={() => set('status', s)}>{s}</button>)}</div>
          </div>
          <div className="flex gap-2">
            <div className="flex-1"><label className="lbl">근무 시작</label><input type="time" className="inp" value={form.ws} onChange={(e) => set('ws', e.target.value)} /></div>
            <div className="flex-1"><label className="lbl">근무 종료</label><input type="time" className="inp" value={form.we} onChange={(e) => set('we', e.target.value)} /></div>
          </div>
          <div><label className="lbl">매니저 모집 마감일시 (선택)</label><input type="datetime-local" className="inp" value={form.deadline} onChange={(e) => set('deadline', e.target.value)} /></div>
          <p className="text-[13px] text-muted bg-sand rounded-xl px-3 py-2.5">입력한 짝꿍코드가 고객 최초 로그인 코드로 자동 저장되며, 영문은 대문자로 변환됩니다.</p>
          <button className="btn-xl !h-14">예약 등록</button>
        </form>

        <div className="flex-1 min-w-0 w-full flex flex-col gap-2">
          <div className="flex gap-2 items-center mb-1">
            {[['전체', events.length], ['확정', nConfirm], ['대기', nWait]].map(([k, n]) => (
              <button key={k} onClick={() => setFilter(k)} className={`h-11 px-5 rounded-full border-[1.5px] font-bold ${filter === k ? 'bg-brown border-brown text-white' : 'bg-white border-[#D8C9B3] text-[#5E4B3A]'}`}>{k} {n}</button>
            ))}
            <span className="flex-1" />
            {view === 'cal' && (<>
              <button className="btn" aria-label="이전 달" onClick={() => setMonth(new Date(y, m - 1, 1))}>‹</button>
              <b className="px-2">{y}년 {m + 1}월</b>
              <button className="btn" aria-label="다음 달" onClick={() => setMonth(new Date(y, m + 1, 1))}>›</button>
            </>)}
          </div>

          {view === 'list' && (<>
            {shown.map((e) => (
              <EventCard
                key={e.id}
                e={e}
                onOpenCodeModal={openCodeModal}
                onOpenManageModal={openManageModal}
              />
            ))}
            {shown.length === 0 && <p className="card p-8 text-center text-muted">해당하는 예약이 없어요.</p>}
          </>)}

          {view === 'cal' && (
            <div className="flex flex-col xl:flex-row gap-4 items-start">
              <div className="card overflow-hidden flex-1 min-w-0 w-full">
                <div className="grid grid-cols-7 bg-sand text-sm font-bold text-[#5E4B3A] text-center">{DAYS.map((d) => <div key={d} className="py-2.5">{d}</div>)}</div>
                <div className="grid grid-cols-7">
                  {cells.map((d, i) => (
                    <button key={i} disabled={!d} onClick={() => setPicked(d)}
                      className={`h-24 border-t border-l border-[#EFE6D8] p-1.5 text-left flex flex-col gap-0.5 overflow-hidden ${d && sameDay(d, picked) ? 'bg-sand' : 'bg-white'}`}>
                      {d && <span className={`text-sm font-bold w-6 h-6 rounded-full flex items-center justify-center ${sameDay(d, new Date()) ? 'bg-brown text-white' : ''}`}>{d.getDate()}</span>}
                      {d && onDay(d).map((e) => (
                        <span key={e.id} className={`text-xs font-bold px-1.5 py-0.5 rounded-md truncate ${e.status === '상담중' ? 'bg-[#F3E2B8] text-[#5E4300]' : 'bg-brown text-white'}`}>
                          {String(new Date(e.event_date).getHours()).padStart(2, '0')}:{String(new Date(e.event_date).getMinutes()).padStart(2, '0')} {e.groom_name}
                        </span>
                      ))}
                    </button>
                  ))}
                </div>
              </div>
              <div className="w-full xl:w-[340px] flex flex-col gap-3">
                <h2 className="text-lg font-extrabold">{picked.getMonth() + 1}월 {picked.getDate()}일 ({DAYS[picked.getDay()]})</h2>
                {onDay(picked).map((e) => (
                  <EventCard
                    key={e.id}
                    e={e}
                    onOpenCodeModal={openCodeModal}
                    onOpenManageModal={openManageModal}
                  />
                ))}
                {onDay(picked).length === 0 && <p className="card p-6 text-center text-muted">이 날은 예약이 없어요.</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      {managingEvent && manageForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={saveManageModal} className="card p-5 w-full max-w-md flex flex-col gap-3 bg-white max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-extrabold">예식 일정 수정 · 라이브 링크</h3>
            <p className="text-sm text-muted">짝꿍코드 {managingEvent.pair_code}</p>

            <div className="flex gap-2">
              <div className="flex-[3]">
                <label className="lbl">예식 날짜</label>
                <input type="date" className="inp" value={manageForm.date} onChange={(e) => setManageForm((p) => ({ ...p, date: e.target.value }))} />
              </div>
              <div className="flex-[2]">
                <label className="lbl">시간</label>
                <input type="time" className="inp" value={manageForm.time} onChange={(e) => setManageForm((p) => ({ ...p, time: e.target.value }))} />
              </div>
            </div>

            <div>
              <label className="lbl">웨딩홀명</label>
              <input className="inp" value={manageForm.hall} onChange={(e) => setManageForm((p) => ({ ...p, hall: e.target.value }))} />
            </div>

            <div>
              <label className="lbl">웨딩홀 지역 (선택)</label>
              <input className="inp" value={manageForm.area} onChange={(e) => setManageForm((p) => ({ ...p, area: e.target.value }))} />
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="lbl">신랑 이름</label>
                <input className="inp" value={manageForm.groom} onChange={(e) => setManageForm((p) => ({ ...p, groom: e.target.value }))} />
              </div>
              <div className="flex-1">
                <label className="lbl">신부 이름</label>
                <input className="inp" value={manageForm.bride} onChange={(e) => setManageForm((p) => ({ ...p, bride: e.target.value }))} />
              </div>
            </div>

            <div>
              <div className="lbl">진행 구분</div>
              <div className="flex gap-1.5">
                {HOST_SIDE.map((side) => (
                  <button
                    type="button"
                    key={side}
                    className={`chip !text-sm ${manageForm.hostSide === side ? 'chip-on' : ''}`}
                    onClick={() => setManageForm((p) => ({ ...p, hostSide: side }))}
                  >
                    {side}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="lbl">신랑측 유튜브 라이브 링크</label>
              <input
                type="url"
                className="inp"
                value={manageForm.groomLiveUrl}
                onChange={(e) => setManageForm((p) => ({ ...p, groomLiveUrl: e.target.value }))}
                placeholder="https://youtube.com/live/..."
              />
            </div>

            <div>
              <label className="lbl">신부측 유튜브 라이브 링크</label>
              <input
                type="url"
                className="inp"
                value={manageForm.brideLiveUrl}
                onChange={(e) => setManageForm((p) => ({ ...p, brideLiveUrl: e.target.value }))}
                placeholder="https://youtube.com/live/..."
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="lbl !mb-0">필요 매니저 인원</span>
              <div className="flex items-center gap-2">
                <button type="button" className="btn !h-9 px-3" onClick={() => setManageForm((p) => ({ ...p, need: Math.max(1, (Number(p.need) || 1) - 1) }))}>−</button>
                <b className="w-12 text-center">{manageForm.need}명</b>
                <button type="button" className="btn !h-9 px-3" onClick={() => setManageForm((p) => ({ ...p, need: Math.min(10, (Number(p.need) || 1) + 1) }))}>+</button>
              </div>
            </div>

            <div>
              <div className="lbl">예약 상태</div>
              <div className="flex gap-1.5 flex-wrap">
                {STATUS.map((s) => (
                  <button
                    type="button"
                    key={s}
                    className={`chip !text-sm ${manageForm.status === s ? 'chip-on' : ''}`}
                    onClick={() => setManageForm((p) => ({ ...p, status: s }))}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="lbl">근무 시작</label>
                <input type="time" className="inp" value={manageForm.ws} onChange={(e) => setManageForm((p) => ({ ...p, ws: e.target.value }))} />
              </div>
              <div className="flex-1">
                <label className="lbl">근무 종료</label>
                <input type="time" className="inp" value={manageForm.we} onChange={(e) => setManageForm((p) => ({ ...p, we: e.target.value }))} />
              </div>
            </div>

            <div>
              <label className="lbl">매니저 모집 마감일시 (선택)</label>
              <input type="datetime-local" className="inp" value={manageForm.deadline} onChange={(e) => setManageForm((p) => ({ ...p, deadline: e.target.value }))} />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                className="btn text-red-700 border-red-200"
                disabled={savingManage || deletingManage}
                onClick={() => deleteEvent(managingEvent)}
              >
                {deletingManage ? '삭제 중...' : '일정 삭제'}
              </button>
              <div className="flex gap-2">
                <button type="button" className="btn" onClick={() => { setManagingEvent(null); setManageForm(null); }}>취소</button>
                <button type="submit" className="btn btn-p" disabled={savingManage || deletingManage}>
                  {savingManage ? '저장 중...' : '저장'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={saveCodeModal} className="card p-5 w-full max-w-sm flex flex-col gap-3 bg-white">
            <h3 className="text-lg font-extrabold">짝꿍코드 · 공유 비번 관리</h3>
            <p className="text-sm text-muted">{editing.groom_name} ♥ {editing.bride_name} · {fmtDate(editing.event_date)}</p>
            <div>
              <label className="lbl">짝꿍코드 (초기 코드)</label>
              <input
                className="inp"
                value={editInitialCode}
                onChange={(e) => setEditInitialCode(toUpperCodeInput(e.target.value, 20))}
                autoFocus
              />
            </div>
            <div>
              <label className="lbl">공유 비번 재설정 (분실·변경 요청 시, 4자 이상)</label>
              <input
                className="inp"
                value={resetShareCode}
                onChange={(e) => setResetShareCode(toUpperCodeInput(e.target.value, 30))}
                placeholder="비워두면 기존 공유 비번 유지"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={forceChangeOnReset}
                onChange={(e) => setForceChangeOnReset(e.target.checked)}
              />
              고객이 다음 로그인 시 직접 새 비번으로 변경하게 초기화
            </label>
            <div className="flex gap-2 justify-end mt-1">
              <button type="button" className="btn" onClick={() => setEditing(null)}>취소</button>
              <button type="submit" className="btn btn-p" disabled={savingCode}>{savingCode ? '저장 중...' : '저장'}</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}