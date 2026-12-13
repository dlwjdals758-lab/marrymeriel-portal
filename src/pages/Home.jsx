import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { toUpperCodeInput } from '../lib/utils';

const PAIR_CODE_REGEX = /^[가-힣A-Z]{2,6}\d{4}$/;
const PIN4_REGEX = /^\d{4}$/;

export default function Home() {
  const navigate = useNavigate();

  const [pairCode, setPairCode] = useState('');
  const [codeVerified, setCodeVerified] = useState(false);
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // 최초 로그인 시 4자리 비밀번호 변경 모달
  const [showPinModal, setShowPinModal] = useState(false);
  const [verifiedPairCode, setVerifiedPairCode] = useState('');
  const [currentPin, setCurrentPin] = useState('000000');
  const [newPin, setNewPin] = useState('');
  const [newPinConfirm, setNewPinConfirm] = useState('');
  const [modalErr, setModalErr] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const handlePairCodeNext = (e) => {
    e.preventDefault();
    setErrorMsg('');
    const normalized = toUpperCodeInput(pairCode, 20);
    setPairCode(normalized);

    if (!PAIR_CODE_REGEX.test(normalized)) {
      setErrorMsg('짝꿍코드는 이름+전화번호 4자리 형식으로 입력해 주세요. (예: 홍길동1234)');
      return;
    }
    setCodeVerified(true);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const normalizedCode = toUpperCodeInput(pairCode, 20);
    const cleanPin = pin.trim();

    if (!PAIR_CODE_REGEX.test(normalizedCode)) {
      setErrorMsg('짝꿍코드 형식을 다시 확인해 주세요. (예: 홍길동1234)');
      return;
    }
    if (!cleanPin) {
      setErrorMsg('비밀번호를 입력해 주세요. (최초 000000)');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('login_couple_portal', {
        p_pair_code: normalizedCode,
        p_credential: cleanPin,
      });

      if (error || !data) {
        setErrorMsg('짝꿍코드 또는 비밀번호가 일치하지 않습니다.');
        return;
      }

      if (data.must_change_code) {
        setVerifiedPairCode(normalizedCode);
        setCurrentPin(cleanPin);
        setNewPin('');
        setNewPinConfirm('');
        setModalErr('');
        setShowPinModal(true);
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
      setLoading(false);
    }
  };

  const handleChangePin = async (e) => {
    e.preventDefault();
    setModalErr('');

    const nextPin = newPin.trim();
    const nextConfirm = newPinConfirm.trim();

    if (!PIN4_REGEX.test(nextPin)) {
      setModalErr('새 비밀번호는 숫자 4자리로 입력해 주세요.');
      return;
    }
    if (nextPin !== nextConfirm) {
      setModalErr('새 비밀번호 확인이 일치하지 않습니다.');
      return;
    }
    if (nextPin === '0000') {
      setModalErr('0000 외의 4자리 숫자를 사용해 주세요.');
      return;
    }

    setSavingPin(true);
    try {
      const { data: ok, error } = await supabase.rpc('change_couple_share_code', {
        p_pair_code: verifiedPairCode,
        p_current_credential: currentPin,
        p_new_share_code: nextPin,
      });

      if (error || !ok) {
        setModalErr('비밀번호 변경에 실패했습니다. 다시 시도해 주세요.');
        return;
      }

      sessionStorage.setItem(
        'couple_session',
        JSON.stringify({
          pair_code: verifiedPairCode,
          credential: nextPin,
        })
      );
      setShowPinModal(false);
      navigate(`/c/${encodeURIComponent(verifiedPairCode)}`);
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <main className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <div className="card w-full max-w-md p-6 flex flex-col gap-5 bg-white">
        <div className="text-center flex flex-col gap-1">
          <h1 className="text-xl font-extrabold">축의금 현황 열람</h1>
          <p className="text-sm text-muted">
            짝꿍코드(이름+전화번호 4자리)와 비밀번호를 아는 가족·신랑·신부가 함께 볼 수 있습니다.
          </p>
        </div>

        <form onSubmit={codeVerified ? handleLogin : handlePairCodeNext} className="flex flex-col gap-3">
          <div>
            <label className="lbl" htmlFor="pair-code">짝꿍코드</label>
            <input
              id="pair-code"
              className="inp"
              value={pairCode}
              disabled={codeVerified}
              onChange={(e) => setPairCode(toUpperCodeInput(e.target.value, 20))}
              placeholder="홍길동1234 (이름 3글자 + 전화번호 4자리)"
              required
            />
          </div>

          {codeVerified && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="lbl !mb-0" htmlFor="couple-pin">비밀번호</label>
                <button
                  type="button"
                  className="text-xs underline text-muted"
                  onClick={() => {
                    setCodeVerified(false);
                    setPin('');
                    setErrorMsg('');
                  }}
                >
                  코드 다시 입력
                </button>
              </div>
              <input
                id="couple-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                className="inp"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="초기 비밀번호 000000 (변경 후 4자리)"
                autoFocus
                required
              />
            </div>
          )}

          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

          <button type="submit" className="btn-xl !h-12" disabled={loading}>
            {loading ? '확인 중...' : codeVerified ? '현황 열람하기' : '다음 (비밀번호 입력)'}
          </button>
        </form>

        <div className="text-center pt-1">
          <Link to="/login" className="text-xs text-muted underline">
            매니저 · 대표 로그인
          </Link>
        </div>
      </div>

      {showPinModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleChangePin} className="card w-full max-w-sm p-6 flex flex-col gap-3 bg-white">
            <h2 className="text-base font-extrabold">비밀번호 변경 (최초 1회)</h2>
            <p className="text-xs text-muted leading-relaxed">
              초기 비밀번호(000000)로 확인되었습니다. 함께 공유할 <b>숫자 4자리</b> 비밀번호로 변경해 주세요.
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              className="inp"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="새 비밀번호 (숫자 4자리)"
              autoFocus
              required
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              className="inp"
              value={newPinConfirm}
              onChange={(e) => setNewPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="새 비밀번호 확인 (숫자 4자리)"
              required
            />
            {modalErr && <p className="text-xs text-red-600">{modalErr}</p>}
            <button type="submit" className="btn-xl !h-12" disabled={savingPin}>
              {savingPin ? '저장 중...' : '저장하고 현황 보기'}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}