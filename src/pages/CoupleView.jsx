import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../lib/useRealtime';
import { fmtDate, toUpperCodeInput } from '../lib/utils';

function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function normalizeSide(side) {
  const v = String(side || '').trim();
  if (v.includes('신랑')) return 'GROOM';
  if (v.includes('신부')) return 'BRIDE';
  return 'OTHER';
}

function normalizeLiveUrl(url) {
  const v = String(url || '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  return `https://${v}`;
}

export default function CoupleView() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [portalData, setPortalData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sideFilter, setSideFilter] = useState('ALL'); // 'ALL' | 'GROOM' | 'BRIDE'
  const [typeFilter, setTypeFilter] = useState('ALL'); // 'ALL' | '현금' | '계좌이체'
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const resolveAuth = useCallback(() => {
    try {
      const raw = sessionStorage.getItem('couple_session');
      const parsed = raw ? JSON.parse(raw) : {};
      const pairCode = toUpperCodeInput(code || parsed?.pair_code || '', 20);
      const credential = String(parsed?.credential || '').trim();
      return { pairCode, credential };
    } catch {
      return { pairCode: toUpperCodeInput(code || '', 20), credential: '' };
    }
  }, [code]);

  const load = useCallback(async ({ silent = false } = {}) => {
    const { pairCode, credential } = resolveAuth();
    if (!pairCode || !credential) {
      setPortalData(null);
      setLoading(false);
      return;
    }

    if (!silent) setLoading(true);
    try {
      const { data, error } = await supabase.rpc('login_couple_portal', {
        p_pair_code: pairCode,
        p_credential: credential,
      });

      if (error || !data || data.must_change_code) {
        setPortalData(null);
        return;
      }

      setPortalData(data);
      setLastSyncedAt(new Date());
    } finally {
      if (!silent) setLoading(false);
    }
  }, [resolveAuth]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRealtimeChange = useCallback(() => {
    load({ silent: true });
  }, [load]);

  useRealtime(
    'entries',
    portalData?.event_id ? `event_id=eq.${portalData.event_id}` : null,
    handleRealtimeChange
  );

  const entries = useMemo(
    () => (Array.isArray(portalData?.entries) ? portalData.entries : []),
    [portalData]
  );

  const sideCounts = useMemo(() => {
    let groom = 0;
    let bride = 0;
    for (const item of entries) {
      const group = normalizeSide(item.side);
      if (group === 'GROOM') groom += 1;
      if (group === 'BRIDE') bride += 1;
    }
    return { all: entries.length, groom, bride };
  }, [entries]);

  const sideEntries = useMemo(() => {
    if (sideFilter === 'ALL') return entries;
    return entries.filter((item) => normalizeSide(item.side) === sideFilter);
  }, [entries, sideFilter]);

  const summary = useMemo(() => {
    if (sideFilter === 'ALL' && portalData?.summary) {
      const s = portalData.summary;
      const cash = Number(s.cash) || 0;
      const transfer = Number(s.transfer) || 0;
      return {
        cash,
        transfer,
        totalAmount: cash + transfer,
        cashCount: Number(s.cashCount) || 0,
        transferCount: Number(s.transferCount) || 0,
        etcTickets: Number(s.etcTickets) || 0,
        totalTickets: Number(s.totalTickets) || 0,
      };
    }

    let cash = 0;
    let transfer = 0;
    let cashCount = 0;
    let transferCount = 0;
    let etcTickets = 0;
    let totalTickets = 0;

    for (const item of sideEntries) {
      const amt = Number(item.amount) || 0;
      const tickets = Number(item.meal_tickets) || 0;
      const isOther = item.side === '기타';
      if (!isOther && item.entry_type === '현금') {
        cash += amt;
        cashCount += 1;
      } else if (!isOther && item.entry_type === '계좌이체') {
        transfer += amt;
        transferCount += 1;
      }
      if (isOther) etcTickets += tickets;
      totalTickets += tickets;
    }

    return {
      cash,
      transfer,
      totalAmount: cash + transfer,
      cashCount,
      transferCount,
      etcTickets,
      totalTickets,
    };
  }, [sideFilter, sideEntries, portalData]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sideEntries.filter((item) => {
      const matchType = typeFilter === 'ALL' || item.entry_type === typeFilter;
      const matchQuery =
        !q ||
        String(item.guest_name || '').toLowerCase().includes(q) ||
        String(item.side || '').toLowerCase().includes(q) ||
        String(item.memo || '').toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [sideEntries, typeFilter, search]);

  const handleLogout = () => {
    sessionStorage.removeItem('couple_session');
    navigate('/');
  };

  if (loading) {
    return <main className="max-w-3xl mx-auto p-6 text-sm text-muted">불러오는 중...</main>;
  }

  if (!portalData) {
    return (
      <main className="max-w-3xl mx-auto p-6">
        <div className="card p-6 text-center flex flex-col items-center gap-3">
          <h1 className="text-lg font-extrabold">인증이 필요합니다</h1>
          <p className="text-sm text-muted">
            짝꿍코드와 비밀번호를 입력해 로그인해야 열람할 수 있습니다.
          </p>
          <Link to="/" className="btn btn-p mt-1">
            로그인 화면으로 이동
          </Link>
        </div>
      </main>
    );
  }

  const groomLiveUrl = normalizeLiveUrl(portalData.groom_live_url);
  const brideLiveUrl = normalizeLiveUrl(portalData.bride_live_url);

  return (
    <main className="max-w-3xl mx-auto p-4 flex flex-col gap-4">
      <section className="card p-5 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs text-muted">짝꿍코드 {portalData.pair_code}</div>
            <h1 className="text-2xl font-extrabold mt-0.5">
              {portalData.groom_name} ♥ {portalData.bride_name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <p className="text-sm text-muted">
                {fmtDate(portalData.event_date)} · {portalData.hall_name}
              </p>

              {groomLiveUrl ? (
                <a
                  href={groomLiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                >
                  신랑측 Live 🤵🎥
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-stone-100 text-stone-400">
                  신랑측 Live 🤵🎥
                </span>
              )}

              {brideLiveUrl ? (
                <a
                  href={brideLiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                >
                  신부측 Live 👰‍♀️🎥
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-stone-100 text-stone-400">
                  신부측 Live 👰‍♀️🎥
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => load({ silent: true })}
              className="btn !h-9 px-3 text-xs"
            >
              새로고침
            </button>
            <button type="button" onClick={handleLogout} className="btn !h-9 px-3 text-xs">
              나가기
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-4">
          <div className="bg-sand rounded-xl p-3">
            <div className="text-xs text-muted">총 축의금 (기타 제외)</div>
            <div className="text-xl font-extrabold">{summary.totalAmount.toLocaleString()}원</div>
          </div>
          <div className="bg-sand rounded-xl p-3">
            <div className="text-xs text-muted">
              현금 ({summary.cashCount}건) / 이체 ({summary.transferCount}건)
            </div>
            <div className="text-sm font-bold mt-1">
              {summary.cash.toLocaleString()} / {summary.transfer.toLocaleString()}
            </div>
          </div>
          <div className="bg-sand rounded-xl p-3">
            <div className="text-xs text-muted">식권 합계 (가족·혼주 {summary.etcTickets}장)</div>
            <div className="text-xl font-extrabold">{summary.totalTickets}장</div>
          </div>
        </div>

        {/* 요약 카드 바로 아래 신랑측 / 신부측 구분 버튼 */}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-stone-100">
          <div className="flex items-center gap-1.5">
            {[
              { key: 'ALL', label: `전체 (${sideCounts.all})` },
              { key: 'GROOM', label: `신랑측 (${sideCounts.groom})` },
              { key: 'BRIDE', label: `신부측 (${sideCounts.bride})` },
            ].map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setSideFilter(btn.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  sideFilter === btn.key
                    ? 'bg-brown text-ivory border-brown'
                    : 'bg-white text-stone-700 border-stone-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted">
            {lastSyncedAt ? `동기화 ${fmtTime(lastSyncedAt.toISOString())}` : '실시간 대기'}
          </span>
        </div>
      </section>

      <section className="card p-5 bg-white flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">실시간 입력 내역 ({filteredEntries.length}건)</h2>

          <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg text-xs font-semibold">
            {['ALL', '현금', '계좌이체'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 rounded-md ${
                  typeFilter === t ? 'bg-white text-brown shadow-sm' : 'text-stone-500'
                }`}
              >
                {t === 'ALL' ? '전체유형' : t}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="성함, 구분(신랑·신부·기타), 메모 검색"
          className="inp"
        />

        {filteredEntries.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted">
            조건에 맞는 축의금 내역이 없습니다.
          </div>
        ) : (
          <div className="overflow-x-auto border border-stone-200 rounded-xl">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-stone-50 text-stone-600 border-b border-stone-200 text-xs">
                  <th className="py-2.5 px-3 text-center font-bold w-16">NO</th>
                  <th className="py-2.5 px-3 text-center font-bold w-24">유형</th>
                  <th className="py-2.5 px-3 text-left font-bold">성함</th>
                  <th className="py-2.5 px-3 text-right font-bold w-32">금액</th>
                  <th className="py-2.5 px-3 text-center font-bold w-20">식권</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredEntries.map((row, idx) => {
                  const no = row.seq_no ?? filteredEntries.length - idx;
                  const sideTag = row.side ? ` · ${row.side}` : '';
                  return (
                    <tr key={row.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-3 text-center text-xs text-muted font-semibold">
                        {no}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-block text-xs font-bold px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                          {row.entry_type || '미분류'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-stone-900">
                        <span>{row.guest_name || '성함 미기재'}</span>
                        {sideTag && <span className="text-xs font-normal text-muted">{sideTag}</span>}
                        {row.memo && (
                          <div className="text-xs font-normal text-muted truncate max-w-xs">
                            {row.memo}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold tabular-nums">
                        {(Number(row.amount) || 0).toLocaleString()}원
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold tabular-nums">
                        {Number(row.meal_tickets) || 0}장
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}