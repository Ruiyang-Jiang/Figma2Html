
import fs from 'fs';
import path from 'path';
import fetch from 'node-fetch';
import { mkdirp } from 'mkdirp';
import { FigmaClient } from './figma.js';
import { mapNode, GenCtx } from './mappers.js';
import { openHtmlDoc, closeHtmlDoc } from './html.js';
import type { AssetRequest } from './types.js';

const OUT_DIR = path.resolve('out');
const ASSET_DIR = path.join(OUT_DIR, 'assets');

function getArg(name:string, def?:string){
  const idx = process.argv.indexOf(`--${name}`);
  if(idx>=0 && process.argv[idx+1]) return process.argv[idx+1];
  return def ?? '';
}

function loadEnvFile(){
  const envPath = path.resolve('.env');
  if(!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for(const line of content.split(/\r?\n/)){
    if(!line || line.trim().startsWith('#')) continue;
    const [key, ...rest] = line.split('=');
    if(!key || !rest.length) continue;
    const value = rest.join('=').trim();
    if(!(key in process.env)) process.env[key.trim()] = value;
  }
}

async function main(){
  loadEnvFile();
  await mkdirp(OUT_DIR); await mkdirp(ASSET_DIR);
  const token = process.env.FIGMA_TOKEN || getArg('token');
  const fileKey = process.env.FIGMA_FILE_KEY || getArg('file');
  const nodeId = process.env.FIGMA_NODE_ID || getArg('node');
  const pageName = getArg('page');

  if(!token || !fileKey) {
    console.error('Missing FIGMA_TOKEN or FILE_KEY. Use .env or --token/--file.');
    process.exit(1);
  }

  const client = new FigmaClient({ token });
  const file: any = await client.getFile(fileKey);

  let root:any = file.document;
  if(pageName){
    const page = root.children.find((n:any)=>n.name===pageName);
    if(!page) throw new Error(`Page not found: ${pageName}`);
    root = page;
  }
  if(nodeId){
    const target = findNode(root, nodeId);
    if(!target) throw new Error(`Node not found: ${nodeId}`);
    root = target;
  }

  const ctx: GenCtx = { css: [], assets: new Map() };
  const htmlBody = mapNode(root, ctx) || '';

  await writeAssets(client, fileKey, ctx.assets);

  const html = [openHtmlDoc(root.name), htmlBody, closeHtmlDoc()].join('\n');
  fs.writeFileSync(path.join(OUT_DIR,'index.html'), html, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR,'styles.css'), ctx.css.join('\n'), 'utf8');

  console.log(`Wrote out/index.html, styles.css, and ${ctx.assets.size} asset(s).`);
}

function findNode(root:any, id:string): any | null {
  if(root.id === id) return root;
  if(Array.isArray(root.children)){
    for(const ch of root.children){
      const r = findNode(ch, id);
      if(r) return r;
    }
  }
  return null;
}

async function writeAssets(client:FigmaClient, fileKey:string, assets:Map<string, AssetRequest>){
  if(!assets.size) return;
  const grouped = new Map<'png'|'svg', AssetRequest[]>();
  for(const asset of assets.values()){
    const list = grouped.get(asset.format) ?? [];
    list.push(asset);
    grouped.set(asset.format, list);
  }

  for(const [format, reqs] of grouped.entries()){
    const ids = reqs.map(r=>r.nodeId);
    const resp: any = await client.getImages(fileKey, ids, format, format === 'png' ? 2 : 1);
    for(const req of reqs){
      const url = resp.images?.[req.nodeId];
      if(!url) continue;
      const data = await fetchBinary(url);
      const outPath = path.join(ASSET_DIR, req.filename);
      fs.writeFileSync(outPath, data);
    }
  }
}

async function fetchBinary(url:string){
  const res = await fetch(url);
  if(!res.ok) throw new Error(`Failed to download asset ${url} (${res.status})`);
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

main().catch(err=>{ console.error(err); process.exit(1); });
