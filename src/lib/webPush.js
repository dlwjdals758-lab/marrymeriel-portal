import { supabase } from './supabase';

const VAPID_PUBLIC_KEY = 'BCeaM5U_bTttlE51j21miQvpmkThXDB3Y1P06uvIekV5C2tGRJ3oWy0kP7DI8aEMobuywgAtlbs1IC6-_7Ycri0';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export async function subscribeManagerPush(managerName = '매니저') {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    alert('이 브라우저는 푸시 알림을 지원하지 않습니다. 아이폰은 사파리에서 [홈 화면에 추가] 후 실행해 주세요.');
    return false;
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    alert('알림 권한이 차단되어 있습니다. 브라우저 설정에서 알림을 허용해 주세요.');
    return false;
  }

  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });

  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      manager_name: managerName,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    { onConflict: 'endpoint' }
  );

  if (error) {
    alert('알림 등록 실패: ' + error.message);
    return false;
  }

  alert(`${managerName}님 기기에 새 일정 알림이 등록되었습니다!`);
  return true;
}