import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Measurements, readDevice } from '../native/device';

export function useMonitoring(enabled: boolean, automatic: boolean) {
  const [data, setData] = useState<Measurements>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<number[]>([]);
  const active = useRef(false);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    if (!active.current) {
      return;
    }
    const id = ++request.current;
    setPending(true);
    try {
      const next = await readDevice();
      if (id === request.current) {
        setData(next);
        setError('');
        const temperature = next.temperature;
        if (temperature !== undefined) {
          setHistory(previous => [...previous.slice(-11), temperature]);
        }
      }
    } catch (failure) {
      if (id === request.current) {
        setError(
          failure instanceof Error
            ? failure.message
            : 'Device data could not be read.',
        );
      }
    } finally {
      if (id === request.current) {
        setPending(false);
      }
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const invalidate = () => {
      active.current = false;
      request.current++;
    };
    const update = (state: string) => {
      if (timer !== undefined) {
        clearInterval(timer);
      }
      active.current = enabled && state === 'active';
      if (active.current) {
        refresh();
        if (automatic) {
          timer = setInterval(refresh, 15000);
        }
      } else {
        invalidate();
        setPending(false);
      }
    };
    update(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', update);
    return () => {
      invalidate();
      if (timer !== undefined) {
        clearInterval(timer);
      }
      subscription.remove();
    };
  }, [enabled, automatic, refresh]);
  return { data, pending, error, history, refresh };
}
