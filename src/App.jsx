import { Routes, Route, Navigate, Link } from 'react-router-dom';
import { supabase } from './lib/supabase';
import Login from './pages/Login.jsx';
import CoupleView from './pages/CoupleView.jsx';
import StaffEntry from './pages/StaffEntry.jsx';
import Admin from './pages/Admin.jsx';
import Recruit from './pages/Recruit.jsx';
import Manager from './pages/Manager.jsx';
import Guard, { Go } from './components/Guard.jsx';

function PendingApproval() {
  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  return (
    <main className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <div className="card max-w-md w-full p-6 text-center flex flex-col gap-3">
        <h1 className="text-xl font-extrabold">가입 승인 대기 중</h1>
        <p className="text-sm text-muted">
          매니저 계정이 아직 승인되지 않았습니다. 대표 승인 후 다시 로그인해 주세요.
        </p>
        <div className="flex gap-2 justify-center mt-2">
          <Link to="/" className="btn">로그인 화면</Link>
          <button type="button" onClick={handleSignOut} className="btn btn-p">로그아웃</button>
        </div>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/c" element={<CoupleView />} />
      <Route path="/c/:code" element={<CoupleView />} />
      <Route path="/pending" element={<PendingApproval />} />
      <Route path="/go" element={<Go />} />
      <Route element={<Guard />}>
        <Route path="/manager" element={<Manager />} />
        <Route path="/staff/:eventId" element={<StaffEntry />} />
      </Route>
      <Route element={<Guard admin />}>
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/recruit" element={<Recruit />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}