/** Lit le corps sans jamais dépasser `max` octets, même si l'en-tête Content-Length manque ou ment. */
export async function lireBorne(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const lecteur = request.body?.getReader();
  if (!lecteur) return new Uint8Array();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await lecteur.cancel();
      return null;
    }
    morceaux.push(value);
  }
  const photo = new Uint8Array(total);
  let pos = 0;
  for (const m of morceaux) {
    photo.set(m, pos);
    pos += m.length;
  }
  return photo;
}
