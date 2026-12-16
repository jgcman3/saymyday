let recordingRequested = false;
export const registrationLimitReached = '오늘 등록할 수 있는 문장을 모두 추가했어요.';

export function requestCreationRecording() {
  recordingRequested = true;
}

export function consumeCreationRecording() {
  const requested = recordingRequested;
  recordingRequested = false;
  return requested;
}
