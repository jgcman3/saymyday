// One navigation handoff only: never persist dictated text or place it in a URL.
let input = '';
let recordingRequested = false;
export const registrationLimitReached = '오늘 등록 한도를 채웠어요.';
export function setCreationInput(value: string) { input = value; }
export function getCreationInput() { return input; }
export function clearCreationInput() { input = ''; }

export function requestCreationRecording() {
  recordingRequested = true;
}

export function consumeCreationRecording() {
  const requested = recordingRequested;
  recordingRequested = false;
  return requested;
}
