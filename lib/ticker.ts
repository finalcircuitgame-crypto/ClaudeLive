export function createTicker(ms: number, cb: () => void): () => void {
  const url = URL.createObjectURL(
    new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' }),
  );
  const worker = new Worker(url);
  worker.onmessage = cb;
  return () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
}
