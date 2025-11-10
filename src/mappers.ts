import { cssFromNode } from './css.js';
import { colorToCss, escapeHtml, px, slugify } from './utils.js';
import type { AssetRequest, AssetRequestInit } from './types.js';

export interface GenCtx {
  css: string[];
  assets: Map<string, AssetRequest>;
}

export function mapNode(node:any, ctx: GenCtx, parent?: any): string | null {
  if(!node || node.visible === false) return null;

  console.log('[mapNode] visiting', {
    id: node.id,
    name: node.name,
    type: node.type,
    parent: parent?.id
  });

  if(node.type === 'DOCUMENT' || node.type === 'CANVAS'){
    return (node.children ?? [])
      .map((child:any)=>mapNode(child, ctx, node))
      .filter(Boolean)
      .join('');
  }

  const className = `${slugify(node.name ?? node.type ?? 'node')}-${node.id.replace(/[:;]/g,'_')}`;
  const css = cssFromNode(node, className, {
    registerAsset: (req)=>ensureAssetPath(node, ctx, req)
  });

  console.log('[mapNode] generated CSS rules', {
    id: node.id,
    className,
    ruleCount: Object.keys(css.rules).length
  });

  applyChildLayout(node, parent, css.rules);
  ensureContainerPositioning(node, css.rules);
  suppressSharedBorders(node, parent, css.rules);

  ctx.css.push(cssSerialize(css.selector, css.rules));
  console.log('[ctx] css appended', {
    id: node.id,
    selector: css.selector,
    totalCssRules: ctx.css.length,
    CssRules: ctx.css
  });

  const childrenHtml = (node.children ?? [])
    .map((child:any)=>mapNode(child, ctx, node))
    .filter(Boolean)
    .join('');

  if(node.type === 'TEXT'){
    console.log('[mapNode] rendering TEXT node', { id: node.id, text: node.characters });
    return renderTextNode(node, className);
  }

  if(isVectorNode(node) && !childrenHtml){
    const assetPath = ensureAssetPath(node, ctx, {
      nodeId: node.id,
      nodeName: node.name ?? node.type ?? 'vector',
      format: 'svg',
      scale: 1,
      reason: 'vector-node'
    });
    console.log('[ctx] vector asset registered', {
      id: node.id,
      assetPath
    });
    return `<img class="${className}" src="${assetPath}" alt="${escapeHtml(node.name ?? node.type ?? 'vector')}"/>`;
  }

  if(node.children?.length){
    console.log('[mapNode] rendering container', { id: node.id, childCount: node.children.length });
  }

  return `<div class="${className}">${childrenHtml}</div>`;
}

function applyChildLayout(node:any, parent:any, rules:Record<string,string>){
  if(!parent) return;
  const parentAutoLayout = Boolean(parent.layoutMode);
  const absolute = shouldAbsolutelyPosition(node, parentAutoLayout);
  console.log('[layout] child positioning', {
    node: node.id,
    parent: parent.id,
    parentAutoLayout,
    nodeLayoutPositioning: node.layoutPositioning,
    absolute
  });

  if(absolute){
    const offset = relativeOffset(node, parent);
    if(offset){
      rules.position = 'absolute';
      rules.left = px(offset.x);
      rules.top = px(offset.y);
      console.log('[layout] absolute offsets', {
        node: node.id,
        offset
      });
    }
    return;
  }

  if(parentAutoLayout){
    if(node.layoutGrow!=null) rules.flexGrow = String(node.layoutGrow);  //auto fill the container
    if(node.layoutShrink!=null) rules.flexShrink = String(node.layoutShrink); //could be compressed
    if(node.layoutAlign){
      const align = translateAlign(node.layoutAlign);
      if(align) rules.alignSelf = align;
    }
    if(node.layoutSizingHorizontal === 'HUG') delete rules.width;
    if(node.layoutSizingHorizontal === 'FILL') rules.width = '100%';
    if(node.layoutSizingVertical === 'HUG') delete rules.height;
    if(node.layoutSizingVertical === 'FILL') rules.height = '100%';
    console.log('[layout] auto-layout props', {
      node: node.id,
      rules: {
        flexGrow: rules.flexGrow,
        flexShrink: rules.flexShrink,
        alignSelf: rules.alignSelf,
        width: rules.width,
        height: rules.height
      }
    });
  }
}

function ensureContainerPositioning(node:any, rules:Record<string,string>){
  if(!Array.isArray(node.children) || !node.children.length) return;
  const hasAbsoluteChildren = node.children.some((child:any)=>shouldAbsolutelyPosition(child, Boolean(node.layoutMode)));
  if(hasAbsoluteChildren){
    rules.position = rules.position ?? 'relative';
    console.log('[layout] container relative positioning', {
      node: node.id,
      reason: 'has absolute children'
    });
  }
}

function shouldAbsolutelyPosition(node:any, parentAutoLayout:boolean){
  if(node.layoutPositioning === 'ABSOLUTE') return true;
  if(parentAutoLayout) return false;
  return true;
}

function relativeOffset(node:any, parent:any){
  const childBB = node.absoluteBoundingBox;
  const parentBB = parent?.absoluteBoundingBox;
  if(!childBB) return null;
  if(!parentBB){
    return { x: childBB.x ?? 0, y: childBB.y ?? 0 };
  }
  return {
    x: (childBB.x ?? 0) - (parentBB.x ?? 0),
    y: (childBB.y ?? 0) - (parentBB.y ?? 0)
  };
}

function suppressSharedBorders(node:any, parent:any, rules:Record<string,string>){
  if(!parent?.layoutMode || parent.layoutMode !== 'VERTICAL') return;
  if((parent.itemSpacing ?? 0) > 0) return;
  if(node.strokeAlign !== 'CENTER') return;
  if(!Array.isArray(node.strokes) || !node.strokes.length) return;
  if(!rules.border) return;
  const siblings = parent.children;
  if(!Array.isArray(siblings)) return;
  const index = siblings.findIndex((child:any)=>child === node);
  if(index <= 0) return;
  rules.borderTop = '0';
  console.log('[layout] suppress shared border', { node: node.id, parent: parent.id });
}

function ensureAssetPath(node:any, ctx:GenCtx, req: AssetRequestInit){
  const key = `${req.nodeId}:${req.reason}:${req.format}`;
  const existing = ctx.assets.get(key);
  if(existing) return `assets/${existing.filename}`;
  const filename = req.filename ?? `${slugify(req.nodeName)}-${req.nodeId.replace(/[:;]/g,'_')}.${req.format}`;
  const entry: AssetRequest = {
    nodeId: req.nodeId,
    format: req.format,
    filename,
    scale: req.scale ?? 1,
    reason: req.reason
  };
  ctx.assets.set(key, entry);
  console.log('[ctx] asset added', {
    nodeId: req.nodeId,
    reason: req.reason,
    format: req.format,
    filename,
    assetCount: ctx.assets.size
  });
  return `assets/${filename}`;
}

function cssSerialize(selector:string, rules:Record<string,string>){
  const body = Object.entries(rules)
    .filter(([,v])=>v!==undefined)
    .map(([k,v])=>{
      const prop = k.replace(/[A-Z]/g, m=>`-${m.toLowerCase()}`);
      return `${prop}:${v};`;
    })
    .join('');
  return `${selector}{${body}}`;
}

function formatText(text:string){
  return escapeHtml(text).replace(/\r?\n/g, '<br/>');
}

function renderTextNode(node:any, className:string){
  const content = formatRichText(node);
  return `<div class="${className}"><span class="${className}__inner" style="display:block;width:100%;text-align:inherit;">${content}</span></div>`;
}

function formatRichText(node:any){
  const text = node.characters ?? '';
  if(!text) return '';
  const overrides = Array.isArray(node.characterStyleOverrides) ? node.characterStyleOverrides : [];
  const table = node.styleOverrideTable ?? {};
  if(!overrides.length || overrides.every((id:number)=>!id)){
    return formatText(text);
  }
  const normalized:number[] = [];
  for(let i=0; i<text.length; i++){
    normalized[i] = overrides[i] ?? 0;
  }
  normalized.push(normalized.length ? normalized[normalized.length-1] ?? 0 : 0);
  let result = '';
  let start = 0;
  let current = normalized[0] ?? 0;
  for(let i=1; i<=text.length; i++){
    const next = normalized[i] ?? 0;
    if(next !== current){
      const chunk = text.slice(start, i);
      result += renderStyledChunk(chunk, node, current, table);
      start = i;
      current = next;
    }
  }
  if(start < text.length){
    result += renderStyledChunk(text.slice(start), node, current, table);
  }
  return result;
}

function renderStyledChunk(chunk:string, node:any, styleId:number, table:any){
  const content = formatText(chunk);
  const styleEntry = styleId && table ? table[String(styleId)] : null;
  const inline = inlineStyleFromOverride(node, styleEntry);
  if(!inline) return content;
  return `<span style="${inline}">${content}</span>`;
}

function inlineStyleFromOverride(node:any, overrideEntry:any){
  if(!overrideEntry) return '';
  const base = node.style ?? {};
  const styles:string[] = [];
  if(overrideEntry.fontFamily && overrideEntry.fontFamily !== base.fontFamily){
    const family = overrideEntry.fontFamily.replace(/'/g, "\\'");
    styles.push(`font-family:'${family}'`);
  }
  if(overrideEntry.fontWeight && overrideEntry.fontWeight !== base.fontWeight){
    styles.push(`font-weight:${overrideEntry.fontWeight}`);
  }
  if(overrideEntry.fontStyle && overrideEntry.fontStyle !== base.fontStyle){
    const fontStyle = normalizeFontStyle(overrideEntry.fontStyle);
    if(fontStyle) styles.push(`font-style:${fontStyle}`);
  }
  if(typeof overrideEntry.fontSize === 'number' && overrideEntry.fontSize !== base.fontSize){
    styles.push(`font-size:${px(overrideEntry.fontSize)}`);
  }
  if(typeof overrideEntry.lineHeightPx === 'number' && overrideEntry.lineHeightPx !== base.lineHeightPx){
    styles.push(`line-height:${px(overrideEntry.lineHeightPx)}`);
  } else if(typeof overrideEntry.lineHeightPercentFontSize === 'number' &&
    overrideEntry.lineHeightPercentFontSize !== base.lineHeightPercentFontSize){
    styles.push(`line-height:${overrideEntry.lineHeightPercentFontSize.toFixed(2)}%`);
  }
  if(typeof overrideEntry.letterSpacing === 'number' && overrideEntry.letterSpacing !== base.letterSpacing){
    if(overrideEntry.letterSpacingUnit === 'PERCENT'){
      styles.push(`letter-spacing:${overrideEntry.letterSpacing.toFixed(2)}%`);
    } else {
      styles.push(`letter-spacing:${px(overrideEntry.letterSpacing)}`);
    }
  }
  if(overrideEntry.textCase && overrideEntry.textCase !== base.textCase){
    const mapped = mapTextCase(overrideEntry.textCase);
    if(mapped) styles.push(`text-transform:${mapped}`);
  }
  if(overrideEntry.textDecoration && overrideEntry.textDecoration !== base.textDecoration){
    const mapped = mapTextDecoration(overrideEntry.textDecoration);
    if(mapped) styles.push(`text-decoration:${mapped}`);
  }
  if(Array.isArray(overrideEntry.fills)){
    const solid = overrideEntry.fills.find((f:any)=>f.type==='SOLID' && f.visible!==false);
    if(solid){
      styles.push(`color:${colorToCss({ ...solid.color, a: solid.opacity ?? solid.color?.a ?? 1 })}`);
    }
  }
  return styles.join(';');
}

function translateAlign(value:string){
  switch(value){
    case 'CENTER': return 'center';
    case 'MAX': return 'flex-end';
    case 'STRETCH': return 'stretch';
    case 'INHERIT': return '';
  }
  return 'flex-start';
}

function isVectorNode(node:any){
  return ['VECTOR','BOOLEAN_OPERATION','ELLIPSE','STAR','POLYGON','LINE'].includes(node.type);
}

function mapTextCase(value:string){
  switch(value){
    case 'UPPER': return 'uppercase';
    case 'LOWER': return 'lowercase';
    case 'TITLE': return 'capitalize';
  }
  return '';
}

function mapTextDecoration(value:string){
  switch(value){
    case 'UNDERLINE': return 'underline';
    case 'STRIKETHROUGH': return 'line-through';
  }
  return '';
}

function normalizeFontStyle(value:string){
  const lower = value.toLowerCase();
  if(lower.includes('italic')) return 'italic';
  if(lower.includes('oblique')) return 'oblique';
  return '';
}
