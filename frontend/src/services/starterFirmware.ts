interface Starter {board:string; source:string; hex:string}
let loading: Promise<Starter[]> | undefined;
export async function findStarter(board:string, source:string) {
  loading ??= fetch(import.meta.env.BASE_URL + 'starters.json').then(response => {
    if (!response.ok) throw new Error('Starter download failed');
    return response.json() as Promise<Starter[]>;
  });
  try {
    const normalize = (s:string) => s.replace(/\r\n/g, '\n');
    return (await loading).find(s => s.board === board && normalize(s.source) === normalize(source))?.hex;
  } catch {
    loading = undefined;
    return undefined;
  }
}
