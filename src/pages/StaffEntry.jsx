import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../lib/useRealtime';
import { fmtDate } from '../lib/utils';

const SIDES = ['신랑', '신부'];
const TYPES = ['현금', '계좌이체', '기타'];
const AMOUNT_PRESETS = [
  { label: '5만원', value: 50000 },
  { label: '10만원', value: 100000 },
  { label: '20만원', value: 200000 },
  { label: '30만원', value: 300000 },
  { label: '50만원', value: 500000 },
  { label: '100만원', value: 1000000 },
];
const TICKET_PRESETS = [1, 2, 3, 5, 10];

function sortEntries(rows = []) {
  const rank = (row) => {
    const t = row.entry_type || row.type || '현금';
    if (t === '현금') return 0;
    if (t === '계좌이체') return 1;
    return 2;
  };

  return [...rows].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 0) return (Number(a.seq_no) || 0) - (Number(b.seq_no) || 0);
    return new Date(a.created_at || 0) - new Date(b.created_at || 0);
  });
}

export default function StaffEntry() {
  const { eventId } = useParams();
  const [eventInfo, setEventInfo] = useState(null);
  const [entries, setEntries] = useState([]);

  const [editingId, setEditingId] = useState(null);
  const [side, setSide] = useState('신랑');
  const [entryType, setEntryType] = useState('현금');
  const [seqNo, setSeqNo] = useState('');
  const [guestName, setGuestName] = useState('');
  const [amount, setAmount] = useState('');
  const [mealTickets, setMealTickets] = useState(1);
  const [memo, setMemo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!eventId) return;
    const [{ data: ev }, { data: list }] = await Promise.all([
      supabase.from('events').select('*').eq('id', eventId).single(),
      supabase.from('entries').select('*').eq('event_id', eventId),
    ]);
    setEventInfo(ev || null);
    setEntries(sortEntries(list || []));
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtime('entries', eventId ? `event_id=eq.${eventId}` : null, load);

  const sideEntries = useMemo(
    () => sortEntries(entries.filter((r) => (r.side || '신랑') === side)),
    [entries, side]
  );

  const nextCashNo = useMemo(() => {
    const maxNo = sideEntries
      .filter((r) => (r.entry_type || r.type || '현금') === '현금')
      .reduce((acc, r) => Math.max(acc, Number(r.seq_no) || 0), 0);
    return String(maxNo + 1);
  }, [sideEntries]);

  useEffect(() => {
    if (!editingId && entryType === '현금') {
      setSeqNo(nextCashNo);
    }
  }, [side, entryType, nextCashNo, editingId]);

  const resetForm = (targetSide = side, targetType = entryType, nextSeq = nextCashNo) => {
    setEditingId(null);
    setSide(targetSide);
    setEntryType(targetType);
    setSeqNo(targetType === '현금' ? nextSeq : '');
    setGuestName('');
    setAmount('');
    setMealTickets(1);
    setMemo('');
  };

  const handleSideChange = (nextSide) => {
    setSide(nextSide);
    if (!editingId && entryType === '현금') {
      setSeqNo('');
    }
  };

  const handleTypeChange = (nextType) => {
    setEntryType(nextType);
    if (nextType === '현금') {
      if (!editingId) setSeqNo(nextCashNo);
    } else if (nextType === '계좌이체') {
      setSeqNo('');
      setAmount('');
    } else {
      setSeqNo('');
      setAmount('');
      if (!mealTickets || Number(mealTickets) < 1) {
        setMealTickets(1);
      }
    }
  };

  const handleEditStart = (row) => {
    const t = row.entry_type || row.type || '현금';
    setEditingId(row.id);
    setSide(row.side || '신랑');
    setEntryType(t);
    setSeqNo(t === '현금' && row.seq_no != null ? String(row.seq_no) : '');
    setGuestName(row.guest_name || '');
    setAmount(t === '현금' && row.amount != null && Number(row.amount) > 0 ? String(Number(row.amount)) : '');
    setMealTickets(Number(row.meal_tickets) || 0);
    setMemo(row.memo || '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!eventId) return;

    const isCash = entryType === '현금';
    const isEtc = entryType === '기타';

    if (isCash && !String(seqNo).trim()) {
      return alert('현금 순번(NO)을 입력해 주세요.');
    }
    if (isCash && (!amount || Number(amount) <= 0)) {
      return alert('금액을 입력해 주세요.');
    }
    if (isEtc && (!mealTickets || Number(mealTickets) <= 0)) {
      return alert('식권 수량을 선택해 주세요.');
    }

    setSaving(true);
    try {
      const payload = {
        event_id: eventId,
        entry_type: entryType,
        seq_no: isCash ? Number(seqNo) : null,
        guest_name: guestName.trim() || (isEtc ? `${side}측 식권` : '성명미상'),
        side,
        amount: isCash ? Number(amount) : null,
        meal_tickets: Number(mealTickets) || 0,
        memo: memo.trim() || null,
      };

      if (editingId) {
        const { error } = await supabase
          .from('entries')
          .update(payload)
          .eq('id', editingId);
        if (error) return alert('수정 실패: ' + error.message);

        resetForm(side, entryType, nextCashNo);
        await load();
        return;
      }

      const { error } = await supabase.from('entries').insert(payload);
      if (error) return alert('저장 실패: ' + error.message);

      setGuestName('');
      setAmount('');
      setMemo('');
      setMealTickets(1);
      if (isCash) {
        setSeqNo(String((Number(seqNo) || 0) + 1));
      } else {
        setSeqNo('');
      }
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    if (!confirm('이 내역을 삭제할까요?')) return;
    const { error } = await supabase.from('entries').delete().eq('id', row.id);
    if (error) return alert('삭제 실패: ' + error.message);
    if (editingId === row.id) {
      resetForm(side, entryType, nextCashNo);
    }
    await load();
  };

  const totals = useMemo(() => {
    let cashTotal = 0;
    let transferTotal = 0;
    let transferCount = 0;
    let ticketTotal = 0;
    let etcTicketTotal = 0;

    for (const r of sideEntries) {
      const t = r.entry_type || r.type || '현금';
      const tickets = Number(r.meal_tickets) || 0;
      ticketTotal += tickets;
      if (t === '현금') {
        cashTotal += Number(r.amount) || 0;
      } else if (t === '계좌이체') {
        transferCount += 1;
        if (r.amount != null) transferTotal += Number(r.amount) || 0;
      } else if (t === '기타') {
        etcTicketTotal += tickets;
      }
    }

    return {
      cashTotal,
      transferTotal,
      transferCount,
      moneyTotal: cashTotal + transferTotal,
      ticketTotal,
      etcTicketTotal,
    };
  }, [sideEntries]);

  return (
    <main className="max-w-[1440px] mx-auto p-4 flex flex-col gap-4 lg:h-screen lg:overflow-hidden">
      <section className="card p-4 flex flex-col gap-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold">현장 축의대 입력</h1>
            {eventInfo && (
              <p className="text-sm text-muted">
                {fmtDate(eventInfo.event_date)} · {eventInfo.groom_name} ♥ {eventInfo.bride_name} · {eventInfo.hall_name}
              </p>
            )}
          </div>
          <div className="flex gap-1.5 bg-sand p-1 rounded-2xl w-56">
            {SIDES.map((s) => (
              <button
                key={s}
                type="button"
                className={`flex-1 h-10 rounded-xl font-bold ${side === s ? 'bg-brown text-white' : 'text-[#5E4B3A]'}`}
                onClick={() => handleSideChange(s)}
              >
                {s}측
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
          <div className="bg-sand rounded-xl p-2.5">
            <div className="text-muted text-xs">{side}측 현금</div>
            <b>{totals.cashTotal.toLocaleString()}원</b>
          </div>
          <div className="bg-sand rounded-xl p-2.5">
            <div className="text-muted text-xs">{side}측 계좌이체 ({totals.transferCount}건)</div>
            <b>{totals.transferTotal > 0 ? `${totals.transferTotal.toLocaleString()}원` : ''}</b>
          </div>
          <div className="bg-sand rounded-xl p-2.5">
            <div className="text-muted text-xs">{side}측 총 축의금</div>
            <b>{totals.moneyTotal.toLocaleString()}원</b>
          </div>
          <div className="bg-sand rounded-xl p-2.5">
            <div className="text-muted text-xs">{side}측 식권 (기타 {totals.etcTicketTotal}장)</div>
            <b>{totals.ticketTotal}장</b>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        <form onSubmit={handleSubmit} className="card p-4 flex flex-col gap-3 lg:col-span-5 lg:overflow-y-auto">
          {editingId && (
            <div className="flex items-center justify-between bg-sand rounded-xl px-3 py-2 text-xs">
              <span className="font-bold">내역 수정 중</span>
              <button
                type="button"
                className="underline font-bold"
                onClick={() => resetForm(side, entryType, nextCashNo)}
              >
                수정 취소
              </button>
            </div>
          )}

          <div className="flex gap-1.5">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className={`chip flex-1 ${entryType === t ? 'chip-on' : ''}`}
                onClick={() => handleTypeChange(t)}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {entryType === '현금' && (
              <div>
                <label className="lbl">NO (순번)</label>
                <input
                  type="number"
                  className="inp"
                  value={seqNo}
                  onChange={(e) => setSeqNo(e.target.value)}
                  placeholder="1"
                />
              </div>
            )}

            <div className={entryType === '현금' ? 'sm:col-span-2' : 'sm:col-span-3'}>
              <label className="lbl">성함</label>
              <input
                className="inp"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="하객 이름"
              />
            </div>
          </div>

          {entryType === '현금' && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="lbl">금액</label>
                  <input
                    type="number"
                    className="inp"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="100000"
                  />
                </div>
                <div>
                  <label className="lbl">식권</label>
                  <input
                    type="number"
                    min="0"
                    className="inp"
                    value={mealTickets}
                    onChange={(e) => setMealTickets(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {AMOUNT_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    className={`chip !flex-none ${Number(amount) === p.value ? 'chip-on' : ''}`}
                    onClick={() => setAmount(String(p.value))}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {entryType === '계좌이체' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
              <div className="bg-sand rounded-xl px-3 py-2.5 text-xs text-muted">
                계좌이체는 NO·금액 공백 처리
              </div>
              <div>
                <label className="lbl">식권</label>
                <input
                  type="number"
                  min="0"
                  className="inp"
                  value={mealTickets}
                  onChange={(e) => setMealTickets(e.target.value)}
                />
              </div>
            </div>
          )}

          {entryType === '기타' && (
            <div className="bg-sand rounded-xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">식권 수량</span>
                <span className="text-sm font-extrabold">{mealTickets}장</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {TICKET_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`chip !flex-none px-3 ${Number(mealTickets) === n ? 'chip-on' : ''}`}
                    onClick={() => setMealTickets(n)}
                  >
                    {n}장
                  </button>
                ))}
                <input
                  type="number"
                  min="1"
                  className="inp w-24"
                  value={mealTickets}
                  onChange={(e) => setMealTickets(e.target.value)}
                />
              </div>
            </div>
          )}

          <div>
            <label className="lbl">메모 (선택)</label>
            <input
              className="inp"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="비고"
            />
          </div>

          <button type="submit" className="btn-xl !h-12 mt-auto" disabled={saving}>
            {saving
              ? '저장 중...'
              : editingId
                ? `${side}측 ${entryType} 수정 저장`
                : `${side}측 ${entryType} 추가`}
          </button>
        </form>

        <section className="card overflow-auto lg:col-span-7 min-h-0">
          <table className="w-full text-sm border-collapse">
            <thead className="bg-sand text-left sticky top-0 z-10">
              <tr>
                <th className="p-2.5 w-16">NO</th>
                <th className="p-2.5 w-24">유형</th>
                <th className="p-2.5">성함</th>
                <th className="p-2.5 text-right">금액</th>
                <th className="p-2.5 text-right w-20">식권</th>
                <th className="p-2.5 w-28 text-center">관리</th>
              </tr>
            </thead>
            <tbody>
              {sideEntries.map((r) => {
                const t = r.entry_type || r.type || '현금';
                const isCash = t === '현금';
                const isEditing = editingId === r.id;
                const hasAmount = isCash && r.amount != null && Number(r.amount) > 0;
                return (
                  <tr
                    key={r.id}
                    className={`border-t border-[#EFE6D8] ${isEditing ? 'bg-sand/70' : ''}`}
                  >
                    <td className="p-2.5 font-bold">{isCash ? r.seq_no : ''}</td>
                    <td className="p-2.5">
                      <span className={`tag ${t === '기타' ? 'tag-w' : ''}`}>{t}</span>
                    </td>
                    <td className="p-2.5">
                      <b>{r.guest_name}</b>
                      {r.memo && <div className="text-xs text-muted">{r.memo}</div>}
                    </td>
                    <td className="p-2.5 text-right font-bold">
                      {hasAmount ? `${Number(r.amount).toLocaleString()}원` : ''}
                    </td>
                    <td className="p-2.5 text-right">{Number(r.meal_tickets) || 0}장</td>
                    <td className="p-2.5 text-center whitespace-nowrap">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          className="btn !h-7 px-2 text-xs"
                          onClick={() => handleEditStart(r)}
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          className="btn !h-7 px-2 text-xs"
                          onClick={() => handleDelete(r)}
                        >
                          삭제
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sideEntries.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted">{side}측 입력 내역이 없어요.</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}