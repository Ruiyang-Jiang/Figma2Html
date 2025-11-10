
import fetch from 'node-fetch';

const BASE = 'https://api.figma.com/v1';

export interface FigmaClientOptions {
  token: string;
}

export class FigmaClient {
  token: string;
  constructor(opts: FigmaClientOptions){
    this.token = opts.token;
  }
  async getFile(fileKey: string){
    const r = await fetch(`${BASE}/files/${fileKey}`, {
      headers: { 'X-Figma-Token': this.token }
    });
    if(!r.ok) throw new Error(`Figma /files failed: ${r.status} ${await r.text()}`);
    return r.json();
  }
  async getImages(fileKey: string, ids: string[], format: 'png'|'svg'='svg', scale=1){
    const url = new URL(`${BASE}/images/${fileKey}`);
    url.searchParams.set('ids', ids.join(','));
    url.searchParams.set('format', format);
    if(scale !== 1) url.searchParams.set('scale', String(scale));
    const r = await fetch(url, { headers: { 'X-Figma-Token': this.token } });
    if(!r.ok) throw new Error(`Figma /images failed: ${r.status} ${await r.text()}`);
    return r.json(); // { images: { [id]: url }, err }
  }
}
