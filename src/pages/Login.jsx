import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { toUpperCodeInput } from '../lib/utils';

const PIN6_REGEX = /^\d{6}$/;

export default function Login() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('couple'); // 'couple' | 'staff'

  // 고객 로그인 상태
  const [pairCode, setPairCode] = useState('');
  const [pin, setPin] = useState('');
  const [coupleErr, setCoupleErr] = useState('');
  const [coupleLoading, setCoupleLoading] = useState(false);

  // 최초 로그인 후 비밀번호(6자리) 변경 팝업 상태
  const [showChangeModal, setShowChangeModal] = useState(false);
  const [tempPairCode, setTempPairCode] = useState('');
  const [currentPin, setCurrentPin] = useState('123456');
  const [newPin, setNewPin] = useState('');
  const [newPinConfirm, setNewPinConfirm] = useState('');
  const [modalErr, setModalErr] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  // 직원 로그인/가입 상태
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffMsg, setStaffMsg] = useState('');
  const [staffLoading, setStaffLoading] = useState(false);

  // 고객 로그인 처리
  const handleCoupleSubmit = async (e) => {
    e.preventDefault();
    setCoupleErr('');

    const normalizedCode = toUpperCodeInput(pairCode, 20);
    const cleanPin = pin.trim();

    if (!normalizedCode) {
      setCoupleErr('짝꿍코드를 입력해 주세요. (예: 홍길동 1234)');
      return;
    }
    if (!cleanPin) {
      setCoupleErr('비밀번호를 입력해 주세요. (초기 123456)');
      return;
    }

    setCoupleLoading(true);
    try {
      const { data, error } = await supabase.rpc('login_couple_portal', {
        p_pair_code: normalizedCode,
        p_credential: cleanPin,
      });

      if (error || !data) {
        setCoupleErr('짝꿍코드 또는 비밀번호가 일치하지 않습니다.');
        return;
      }

      if (data.must_change_code) {
        setTempPairCode(normalizedCode);
        setCurrentPin(cleanPin);
        setNewPin('');
        setNewPinConfirm('');
        setModalErr('');
        setShowChangeModal(true);
        return;
      }

      sessionStorage.setItem(
        'couple_session',
        JSON.stringify({
          event_id: data.event_id,
          pair_code: normalizedCode,
          credential: cleanPin,
        })
      );
      navigate(`/c/${encodeURIComponent(normalizedCode)}`);
    } finally {
      setCoupleLoading(false);
    }
  };

// 최초 로그인 후 고객 희망 비밀번호(6자리) 변경
  const handleSaveNewPin = async (e) => {
    e.preventDefault();
    setModalErr('');

    const nextPin = newPin.trim();
    const confirmPin = newPinConfirm.trim();

    if (!PIN6_REGEX.test(nextPin)) {
      setModalErr('새 비밀번호는 숫자 6자리로 입력해 주세요.');
      return;
    }
    if (nextPin === '123456') {
      setModalErr('초기 비밀번호(123456)와 다른 숫자 6자리를 입력해 주세요.');
      return;
    }
    if (nextPin !== confirmPin) {
      setModalErr('입력한 비밀번호가 서로 다릅니다.');
      return;
    }

    setSavingPin(true);
    try {
      const { data: res, error } = await supabase.rpc('change_couple_share_code', {
        p_pair_code: tempPairCode,
        p_current_credential: currentPin,
        p_new_share_code: nextPin,
      });

      if (error || !res?.ok) {
        const reasonMap = {
          SAME_AS_DEFAULT: '초기 비밀번호(123456)와 다른 숫자 6자리를 입력해 주세요.',
          INVALID_FORMAT: '숫자 6자리만 입력할 수 있습니다.',
          EVENT_NOT_FOUND: '행사(짝꿍코드)를 찾을 수 없거나 비활성화되었습니다.',
          WRONG_INITIAL_PIN: '초기 비밀번호(123456)가 일치하지 않습니다.',
          WRONG_CURRENT_PIN: '현재 비밀번호가 일치하지 않습니다.',
        };
        setModalErr(reasonMap[res?.reason] || error?.message || '비밀번호 변경에 실패했습니다.');
        return;
      }

      sessionStorage.setItem(
        'couple_session',
        JSON.stringify({
          pair_code: tempPairCode,
          credential: nextPin,
        })
      );
      setShowChangeModal(false);
      navigate(`/c/${encodeURIComponent(tempPairCode)}`);
    } finally {
      setSavingPin(false);
    }
  };

  // 직원 로그인 / 회원가입
  const handleStaffSubmit = async (e) => {
    e.preventDefault();
    setStaffMsg('');
    setStaffLoading(true);

    if (isSignup) {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name: staffName } },
      });
      setStaffLoading(false);
      if (error) {
        setStaffMsg(error.message);
      } else {
        setStaffMsg('가입 신청이 완료되었습니다. 대표 승인 후 로그인할 수 있습니다.');
        setIsSignup(false);
      }
      return;
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      setStaffLoading(false);
      setStaffMsg('이메일 또는 비밀번호를 확인해 주세요.');
      return;
    }

    const { data: profile, error: pfErr } = await supabase
      .from('profiles')
      .select('role, status')
      .eq('id', data.user.id)
      .maybeSingle();

    setStaffLoading(false);

    if (pfErr || !profile) {
      setStaffMsg('계정 정보를 찾지 못했습니다. DB(profiles) 연결을 확인해 주세요.');
      return;
    }
    if (profile.status !== 'approved') {
      navigate('/pending', { replace: true });
      return;
    }
    navigate(profile.role === 'admin' ? '/admin' : '/manager', { replace: true });
  };

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-sm p-6 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="h-12 px-5 rounded-2xl bg-brown text-ivory font-extrabold text-base tracking-wide inline-flex items-center justify-center">
            Marrymeriel
          </div>
          <p className="text-xs text-stone-500">축의대 실시간 정산 시스템</p>
        </div>

        {/* 상단 탭 전환 */}
        <div className="grid grid-cols-2 bg-stone-100 p-1 rounded-xl text-sm font-semibold">
          <button
            type="button"
            onClick={() => setTab('couple')}
            className={`py-2 rounded-lg ${tab === 'couple' ? 'bg-white text-brown shadow-sm' : 'text-stone-500'}`}
          >
            고객 (신랑·신부·가족)
          </button>
          <button
            type="button"
            onClick={() => setTab('staff')}
            className={`py-2 rounded-lg ${tab === 'staff' ? 'bg-white text-brown shadow-sm' : 'text-stone-500'}`}
          >
            매니저 / 대표
          </button>
        </div>

        {tab === 'couple' ? (
          <form onSubmit={handleCoupleSubmit} className="space-y-4">
            <p className="text-xs text-stone-500 leading-relaxed">
              짝꿍코드(<b>이름3글자 + 전화번호 4자리</b>)와 비밀번호를 아는 신랑·신부·가족 누구나 열람할 수 있습니다.
            </p>

            <div>
              <label className="lbl" htmlFor="pair-code">짝꿍코드</label>
              <input
                id="pair-code"
                type="text"
                value={pairCode}
                onChange={(e) => setPairCode(toUpperCodeInput(e.target.value, 20))}
                placeholder="예: 홍길동 1234 (이름 3글자 + 전화번호 4자리)"
                className="w-full border rounded-xl px-4 py-3 text-sm"
                required
              />
            </div>

            <div>
              <label className="lbl" htmlFor="couple-pin">비밀번호</label>
              <input
                id="couple-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="초기 비밀번호 123456 (변경 후 숫자 6자리)"
                className="w-full border rounded-xl px-4 py-3 text-sm"
                required
              />
            </div>

            {coupleErr && <p className="text-xs text-red-600">{coupleErr}</p>}

            <button
              type="submit"
              disabled={coupleLoading}
              className="w-full py-3 rounded-xl bg-brown text-ivory font-bold text-sm"
            >
              {coupleLoading ? '확인 중...' : '축의금 현황 보기'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleStaffSubmit} className="space-y-3">
            {isSignup && (
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="이름 (실명)"
                className="w-full border rounded-xl px-4 py-3 text-sm"
                required
              />
            )}
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="이메일"
              className="w-full border rounded-xl px-4 py-3 text-sm"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호"
              className="w-full border rounded-xl px-4 py-3 text-sm"
              required
            />

            {staffMsg && <p className="text-xs text-brown">{staffMsg}</p>}

            <button
              type="submit"
              disabled={staffLoading}
              className="w-full py-3 rounded-xl bg-brown text-ivory font-bold text-sm"
            >
              {staffLoading ? '처리 중...' : isSignup ? '매니저 가입 신청' : '로그인'}
            </button>

            <button
              type="button"
              onClick={() => { setIsSignup((v) => !v); setStaffMsg(''); }}
              className="w-full text-xs text-stone-500 underline pt-1"
            >
              {isSignup ? '이미 계정이 있으신가요? 로그인' : '신규 매니저 회원가입'}
            </button>
          </form>
        )}
      </div>

      {/* 최초 로그인 비밀번호(6자리) 변경 팝업 */}
      {showChangeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveNewPin}
            className="w-full max-w-sm bg-white rounded-3xl p-6 space-y-4 shadow-lg"
          >
            <h2 className="text-base font-bold text-brown">공유 비밀번호 설정 (6자리)</h2>
            <p className="text-xs text-stone-600 leading-relaxed">
              DKS초기 비밀번호(123456)로 로그인하셨습니다. 신랑·신부·혼주·가족이 함께 사용할 숫자 6자리 비밀번호로 변경해 주세요.
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="새 비밀번호 (숫자 6자리)"
              className="w-full border rounded-xl px-4 py-3 text-sm"
              autoFocus
              required
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPinConfirm}
              onChange={(e) => setNewPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="새 비밀번호 다시 입력 (숫자 6자리)"
              className="w-full border rounded-xl px-4 py-3 text-sm"
              required
            />
            {modalErr && <p className="text-xs text-red-600">{modalErr}</p>}
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-brown text-ivory font-bold text-sm"
            >
              {savingPin ? '저장 중...' : '저장하고 현황 열람하기'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}