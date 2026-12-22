export class FormError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}
export function field(data: FormData, name: string, max: number, required = false) {
  const value = data.get(name);
  if (value !== null && typeof value !== 'string') throw new FormError('Champ invalide.');
  const text = String(value ?? '').trim();
  if (text.length > max || (required && !text)) throw new FormError('Vérifiez les champs obligatoires et leur longueur.');
  return text;
}
export async function readForm(request: Request, maximum = 70000) {
  if (Number(request.headers.get('content-length') || 0) > maximum) throw new FormError('Le fichier est trop volumineux.', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new FormError('Formulaire vide.');
  const parts: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maximum) { await reader.cancel(); throw new FormError('Le fichier est trop volumineux.', 413); }
    parts.push(value);
  }
  try {
    return await new Response(Buffer.concat(parts), { headers: { 'content-type': request.headers.get('content-type') || '' } }).formData();
  } catch { throw new FormError('Formulaire invalide.'); }
}
export const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export function failure(error: unknown) {
  if (error instanceof FormError) return json({ error: error.message }, error.status);
  console.error('Operation failed', error instanceof Error ? error.message : 'unknown');
  return json({ error: 'Une erreur est survenue. Vos modifications sont conservées dans le formulaire. Réessayez.' }, 500);
}
