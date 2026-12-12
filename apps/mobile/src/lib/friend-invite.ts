export function friendInviteCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const compact = value.trim().replace(/-/g, '').toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(compact)) return null;
  return [
    compact.slice(0, 8), compact.slice(8, 12), compact.slice(12, 16),
    compact.slice(16, 20), compact.slice(20),
  ].join('-');
}

export function inviteCodeError(code?: string) {
  if (code === 'invalid_friend_code') return '초대 코드를 찾을 수 없어요. 친구에게 코드를 다시 받아 주세요.' as const;
  if (code === 'self_friend_invite') return '내 초대 코드는 사용할 수 없어요.' as const;
}
