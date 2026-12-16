// One tracker per account and local study day. Revealing never waits for the
// network, but the server must know about the hint before it scores the card.
export function createAnswerExposures(write: (id: string) => Promise<void>) {
  const requests = new Map<string, Promise<boolean>>();

  function send(id: string) {
    const request = write(id).then(() => true, () => false);
    requests.set(id, request);
    return request;
  }

  return {
    mark(id: string) {
      if (!requests.has(id)) send(id);
    },
    async beforeStudy(id: string) {
      const request = requests.get(id);
      if (!request || await request) return;
      // Keep failures pending for the existing "retry result" action.
      const retry = requests.get(id) === request ? send(id) : requests.get(id);
      if (!await retry) throw new Error('exposure_not_saved');
    },
  };
}
