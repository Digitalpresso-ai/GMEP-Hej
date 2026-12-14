import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx } from './cx';

/** 시안의 표시 시간(ms) */
export const TOAST_DURATION = 2600;

type ShowToast = (message: string) => void;

const ToastContext = createContext<ShowToast | null>(null);

/**
 * 시안 #toast: 화면 아래 가운데 알림. 앱 최상위에 한 번 둔다.
 * role="status" 요소는 늘 문서에 있어야 화면 낭독기가 바뀐 문구를 읽으므로, 숨길 때도 요소를 남긴다.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback<ShowToast>((text) => {
    setMessage(text);
    setVisible(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setVisible(false), TOAST_DURATION);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        className={cx(
          'pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-ink px-[18px] py-2.5 text-[15px] text-bg transition-opacity duration-200',
          visible ? 'opacity-100' : 'opacity-0',
        )}
      >
        {message}
      </div>
    </ToastContext.Provider>
  );
}

/** 알림을 띄우는 함수를 돌려준다. 예: `const toast = useToast(); toast('저장했습니다')` */
export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast는 ToastProvider 안에서만 사용할 수 있습니다.');
  return show;
}
