import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { RegistrationQuota } from '../../../../packages/contracts';
import { useApp } from './state';
import { supabase } from './supabase';

type QuotaResult = { owner: string; today: string; quota: RegistrationQuota | null };

export function useRegistrationQuota() {
  const { profile, today } = useApp();
  const owner = profile?.id;
  const [result, setResult] = useState<QuotaResult>();
  const request = useRef(0);

  const reload = useCallback(async () => {
    if (!owner) return;
    const sequence = ++request.current;
    let quota: RegistrationQuota | null = null;
    try {
      const { data, error } = await supabase.rpc('today_registration_status').maybeSingle<RegistrationQuota>();
      if (!error) quota = data;
    } catch { /* Keep the form usable when the status request fails. */ }
    if (sequence === request.current) setResult({ owner, today, quota });
  }, [owner, today]);

  useFocusEffect(useCallback(() => {
    void reload();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void reload();
    });
    return () => { request.current++; subscription.remove(); };
  }, [reload]));

  const quota = result && result.owner === owner && result.today === today ? result.quota : undefined;
  const dailyRemaining = quota ? quota.daily_remaining ?? Math.max(0, quota.daily_limit - quota.registered) : undefined;
  const remaining = dailyRemaining === undefined ? undefined
    : dailyRemaining + (quota?.signup_remaining ?? 0) + (quota?.invite_remaining ?? 0);
  return { quota, remaining, dailyRemaining, reload };
}
