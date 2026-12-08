// One navigation handoff only: never persist dictated text or place it in a URL.
let input = '';
export function setCreationInput(value: string) { input = value; }
export function getCreationInput() { return input; }
export function clearCreationInput() { input = ''; }
