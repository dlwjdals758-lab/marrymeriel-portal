import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = 확인 중
  const [me, setMe] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    if (!session) { setMe(null); return; }
    setMe(undefined);
    supabase.from('managers').select('*').eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => setMe(data));
  }, [session]);

  const loading = session === undefined || me === undefined;
  return <Ctx.Provider value={{ session, me, loading }}>{children}</Ctx.Provider>;
}
