import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { seenYears } from './passportInvite';

/** The home airport somebody chose themselves on the passport's compass page, and the years they have been invited to open. Kept on this phone only. */
const HOME = 'stayodds_passport_home_v1', INVITED = 'stayodds_passport_invite_v1';

export function usePassportHome(): [string | null, (code: string) => void] {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(HOME).then((v) => { if (on && v) setCode((was) => was ?? v); }).catch(() => undefined);
    return () => { on = false; };
  }, []);
  return [code, (v) => { setCode(v); AsyncStorage.setItem(HOME, v).catch(() => undefined); }];
}

export const invitedYears = (): Promise<number[]> => AsyncStorage.getItem(INVITED).then(seenYears);
export const markInvited = async (year: number): Promise<void> => {
  const was = await invitedYears().catch(() => [] as number[]);
  if (!was.includes(year)) await AsyncStorage.setItem(INVITED, JSON.stringify([...was, year])).catch(() => undefined);
};
