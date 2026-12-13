import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { supabase } from '../lib/supabase';

function Nav() {
  const { me } = useAuth();
  const nav = useNavigate();
  const link = ({ isActive }) =>
    `px-4 h-11 flex items-center rounded-xl font-bold text-sm ${isActive ? 'bg-brown text-white' : 'text-brown'}`;

  return (
    <header className="bg-white border-b border-line">
      <div className="max-w-[1400px] mx-auto px-4 h-16 flex items-center gap-2">
        <Link to="/go" className="font-extrabold text-lg mr-4">Marrymeriel</Link>
        {me?.is_admin && <NavLink to="/admin" end className={link}>예약현황</NavLink>}
        {me?.is_admin && <NavLink to="/admin/recruit" className={link}>매니저 모집·배정</NavLink>}
        <NavLink to="/manager" className={link}>내 일정·근무 신청</NavLink>
        <span className="flex-1" />
        <span className="text-sm text-muted hidden sm:block">{me?.name}</span>
        <button
          className="btn"
          onClick={async () => {
            await supabase.auth.signOut();
            nav('/');
          }}
        >
          로그아웃
        </button>
      </div>
    </header>
  );
}

function PendingScreen({ status, onLogout }) {
  const isRejected = status === 'rejected';
  return (
    <main className="max-w-md mx-auto p-6">
      <div className="card p-6 flex flex-col gap-3 text-center">
        <h1 className="text-xl font-extrabold">
          {isRejected ? '가입 승인이 거절되었어요' : '대표 승인 대기 중이에요'}
        </h1>
        <p className="text-sm text-muted">
          {isRejected
            ? '접근 권한이 제한되었습니다. 대표에게 문의해 주세요.'
            : '승인이 완료되면 예약·근무 화면을 이용할 수 있습니다.'}
        </p>
        <button className="btn mt-2" onClick={onLogout}>로그아웃</button>
      </div>
    </main>
  );
}

// 로그인한 직원 중 승인(approved)된 계정만 통과. admin 이면 관리자만 통과.
export default function Guard({ admin }) {
  const { session, me, loading } = useAuth();
  const nav = useNavigate();

  if (loading) return <p className="p-6">불러오는 중…</p>;
  if (!session) return <Navigate to="/login" replace />;
  if (!me) return <p className="p-6">등록되지 않은 계정이에요. 대표에게 문의해 주세요.</p>;

  const status = me.status ?? 'approved';
  if (status !== 'approved') {
    return (
      <PendingScreen
        status={status}
        onLogout={async () => {
          await supabase.auth.signOut();
          nav('/');
        }}
      />
    );
  }

  if (admin && !me.is_admin) return <Navigate to="/manager" replace />;
  return (<><Nav /><Outlet /></>);
}

// 로그인 후 역할 및 승인 상태에 맞는 첫 화면으로 이동
export function Go() {
  const { session, me, loading } = useAuth();
  const nav = useNavigate();

  if (loading) return <p className="p-6">불러오는 중…</p>;
  if (!session) return <Navigate to="/login" replace />;
  if (!me) return <p className="p-6">로그인은 됐지만 managers 테이블에 연결된 계정이 없어요. (UID 확인 필요)</p>;

  const status = me.status ?? 'approved';
  if (status !== 'approved') {
    return (
      <PendingScreen
        status={status}
        onLogout={async () => {
          await supabase.auth.signOut();
          nav('/');
        }}
      />
    );
  }

  return <Navigate to={me.is_admin ? '/admin' : '/manager'} replace />;
}