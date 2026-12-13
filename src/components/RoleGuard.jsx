import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';

export default function RoleGuard({ allowRoles = ['admin', 'staff'], children }) {
  const [state, setState] = useState({ loading: true, user: null, profile: null });

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        if (mounted) setState({ loading: false, user: null, profile: null });
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role, status, name')
        .eq('id', session.user.id)
        .single();

      if (mounted) {
        setState({ loading: false, user: session.user, profile });
      }
    };

    load();
    return () => { mounted = false; };
  }, []);

  if (state.loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm">권한 확인 중...</div>;
  }

  if (!state.user) {
    return <Navigate to="/login" replace />;
  }

  if (!state.profile || state.profile.status !== 'approved') {
    return <Navigate to="/pending" replace />;
  }

  if (!allowRoles.includes(state.profile.role)) {
    return <Navigate to={state.profile.role === 'admin' ? '/admin' : '/staff'} replace />;
  }

  return children;
}