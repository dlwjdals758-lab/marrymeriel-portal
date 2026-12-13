import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

// table 의 데이터가 추가·수정·삭제되면 onChange 를 실행합니다.
export function useRealtime(table, filter, onChange) {
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const ch = supabase
      .channel(`rt-${table}-${filter || 'all'}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, () => cb.current())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [table, filter]);
}
