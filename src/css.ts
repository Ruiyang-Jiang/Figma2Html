import { colorToCss, fourCornerRadius, linearGradientToCss, radialGradientToCss, angularGradientToCss, px } from './utils.js';
import type { AssetRequestInit } from './types.js';

interface CssFromNodeOptions {
  registerAsset: (req: AssetRequestInit) => string;
}

type CssRules = Record<string, string>;

export function cssFromNode(node:any, className:string, opts: CssFromNodeOptions){
  const rules: CssRules = {};
  console.log('[cssFromNode] start', { id: node.id, className, type: node.type });
  applySizing(node, rules);
  applyLayout(node, rules);
  applyFills(node, rules, opts);
  applyStroke(node, rules);
  applyEffects(node, rules);
  applyMisc(node, rules);
  applyRotation(node, rules);
  applyText(node, rules);

  console.log('[cssFromNode] finish', { id: node.id, rules });
  return { selector: `.${className}`, rules };
}

/*
 * Figma -> CSS (applySizing)
 * absoluteBoundingBox.width/height or size.width/height  => width/height (px)
 */
function applySizing(node:any, rules:CssRules){
  const bb = node.absoluteBoundingBox ?? node.size;
  console.log('[css] sizing', { id: node.id, bb });
  if(bb?.width!=null) rules.width = px(bb.width);
  if(bb?.height!=null) rules.height = px(bb.height);
  console.log('[css] sizing result', { id: node.id, rules });
}

/*
 * Figma -> CSS (applyLayout)
 * layoutMode (HORIZONTAL/VERTICAL)      => display:flex + flex-direction
 * layoutWrap                            => flex-wrap
 * primaryAxisAlignItems                 => justify-content
 * counterAxisAlignItems                 => align-items
 * itemSpacing                           => gap
 * paddingTop/Right/Bottom/Left          => padding shorthand
 * clipsContent                          => overflow:hidden
 */
function applyLayout(node:any, rules:CssRules){
  console.log('[css] layout', {
    id: node.id,
    layoutMode: node.layoutMode,
    wrap: node.layoutWrap,
    padding: {
      top: node.paddingTop,
      right: node.paddingRight,
      bottom: node.paddingBottom,
      left: node.paddingLeft
    }
  });
  if(node.layoutMode){
    rules.display = 'flex';
    rules.flexDirection = node.layoutMode === 'HORIZONTAL' ? 'row' : 'column';
    if(node.layoutWrap === 'WRAP') rules.flexWrap = 'wrap';
    else if(node.layoutWrap === 'WRAP_REVERSE') rules.flexWrap = 'wrap-reverse';
    if(node.primaryAxisAlignItems) rules.justifyContent = translatePrimary(node.primaryAxisAlignItems);
    if(node.counterAxisAlignItems) rules.alignItems = translateCounter(node.counterAxisAlignItems);
    if(node.itemSpacing!=null) rules.gap = px(node.itemSpacing);
  } else if(!rules.display){
    rules.display = 'block';
  }

  if(node.paddingLeft!=null || node.paddingRight!=null || node.paddingTop!=null || node.paddingBottom!=null){
    const top = node.paddingTop ?? 0;
    const right = node.paddingRight ?? top;
    const bottom = node.paddingBottom ?? top;
    const left = node.paddingLeft ?? right;
    rules.padding = `${px(top)} ${px(right)} ${px(bottom)} ${px(left)}`;
  }

  if(node.clipsContent) rules.overflow = 'hidden';
  console.log('[css] layout result', { id: node.id, rules });
}

/*
 * Figma -> CSS (applyFills)
 * fills SOLID                           => background-color (rgba)
 * fills GRADIENT_LINEAR + gradientStops => background: linear-gradient
 * fills IMAGE                           => background-image:url(...) + cover/no-repeat/center
 * backgroundColor fallback              => background-color
 */
function applyFills(node:any, rules:CssRules, opts:CssFromNodeOptions){
  if(node.type === 'TEXT'){
    console.log('[css] fills skipped for TEXT node', { id: node.id });
    return;
  }
  const paints = Array.isArray(node.fills) ? node.fills.filter((f:any)=>f.visible!==false) : [];
  console.log('[css] fills', { id: node.id, paintCount: paints.length });
  if(!paints.length && node.backgroundColor){
    paints.push({ type:'SOLID', color: node.backgroundColor });
  }
  if(!paints.length) return;
  const layers:string[] = [];
  let hasImage = false;
  for(const fill of paints){
    if(fill.type==='SOLID'){
      const alpha = typeof fill.opacity === 'number' ? fill.opacity : 1;
      layers.push(colorToCss({ ...fill.color, a: (fill.color?.a ?? 1) * alpha }));
    } else if(fill.type==='GRADIENT_LINEAR'){
      layers.push(linearGradientToCss(fill));
    } else if(fill.type==='GRADIENT_RADIAL' || fill.type==='GRADIENT_DIAMOND'){
      const radial = radialGradientToCss(fill);
      if(radial) layers.push(radial);
    } else if(fill.type==='GRADIENT_ANGULAR'){
      const angular = angularGradientToCss(fill);
      if(angular) layers.push(angular);
    } else if(fill.type==='IMAGE'){
      const assetPath = opts.registerAsset({
        nodeId: node.id,
        nodeName: node.name ?? node.type ?? 'node',
        format: 'png',
        scale: 2,
        reason: 'image-fill'
      });
      hasImage = true;
      layers.push(`url(${assetPath})`);
      applyImageScaleMode(fill, rules);
    }
  }
  if(!layers.length) return;
  rules.background = layers.join(', ');
  if(hasImage){
    if(!rules.backgroundSize) rules.backgroundSize = 'cover';
    if(!rules.backgroundRepeat) rules.backgroundRepeat = 'no-repeat';
    if(!rules.backgroundPosition) rules.backgroundPosition = 'center';
  }
  console.log('[css] fills result', { id: node.id, rules });
}

/*
 * Figma -> CSS (applyStroke)
 * strokes + strokeWeight                => border width/color
 * strokeAlign INSIDE/OUTSIDE            => inset/regular box-shadow ring
 */
function applyStroke(node:any, rules:CssRules){
  if(!node.strokes?.length || !node.strokeWeight) return;
  console.log('[css] stroke', { id: node.id, weight: node.strokeWeight, align: node.strokeAlign });
  const stroke = node.strokes.find((s:any)=>s.visible!==false);
  if(!stroke) return;
  const col = colorToCss({ ...stroke.color, a: (stroke.opacity ?? stroke.color?.a ?? 1) });
  if(node.strokeAlign === 'INSIDE'){
    rules.boxShadow = mergeShadow(rules.boxShadow, `inset 0 0 0 ${px(node.strokeWeight)} ${col}`);
  } else if(node.strokeAlign === 'OUTSIDE'){
    rules.boxShadow = mergeShadow(rules.boxShadow, `0 0 0 ${px(node.strokeWeight)} ${col}`);
  } else {
    rules.border = `${px(node.strokeWeight)} solid ${col}`;
  }
  console.log('[css] stroke result', { id: node.id, rules });
}

/*
 * Figma -> CSS (applyEffects)
 * effects (DROP_SHADOW/INNER_SHADOW)    => box-shadow entries
 * type INNER_SHADOW                     => add inset prefix
 * order: inset?, offset.x, offset.y, radius, spread, color
 */
function applyEffects(node:any, rules:CssRules){
  if(!Array.isArray(node.effects)) return;
  if(node.effects.length){
    console.log('[css] effects', { id: node.id, effects: node.effects.length });
  }
  for(const effect of node.effects){
    if(effect.visible === false) continue;
    if(effect.type === 'DROP_SHADOW' || effect.type === 'INNER_SHADOW'){
      const col = colorToCss({ ...effect.color, a: effect.color?.a ?? 1 });
      const prefix = effect.type === 'INNER_SHADOW' ? 'inset ' : '';
      const shadow = `${prefix}${effect.offset?.x ?? 0}px ${effect.offset?.y ?? 0}px ${effect.radius ?? 0}px ${effect.spread ?? 0}px ${col}`;
      rules.boxShadow = mergeShadow(rules.boxShadow, shadow);
    } else if(effect.type === 'LAYER_BLUR'){
      const blur = blurString(effect.radius);
      if(blur){
        const merged = mergeFilter(rules.filter, blur);
        if(merged) rules.filter = merged;
      }
    } else if(effect.type === 'BACKGROUND_BLUR'){
      const blur = blurString(effect.radius);
      if(blur){
        const merged = mergeFilter(rules.backdropFilter, blur);
        if(merged) rules.backdropFilter = merged;
        if(!rules.background && !rules.backgroundColor){
          rules.backgroundColor = 'rgba(255,255,255,0.001)';
        }
      }
    }
  }
  console.log('[css] effects result', { id: node.id, rules });
}

/*
 * Figma -> CSS (applyMisc)
 * cornerRadius/rectangleCornerRadii     => border-radius (single或四角)
 * opacity                               => opacity
 * blendMode                             => mix-blend-mode
 */
function applyMisc(node:any, rules:CssRules){
  console.log('[css] misc', { id: node.id, opacity: node.opacity, blendMode: node.blendMode });
  const radius = fourCornerRadius(node);
  if(radius !== '0') rules.borderRadius = radius;
  if(typeof node.opacity === 'number' && node.opacity !== 1){
    rules.opacity = node.opacity.toFixed(3);
  }
  if(node.blendMode && node.blendMode !== 'PASS_THROUGH'){
    rules.mixBlendMode = node.blendMode.toLowerCase().replace(/_/g,'-');
  }
  console.log('[css] misc result', { id: node.id, rules });
}

/*
 * Figma -> CSS (applyRotation)
 * rotation (degrees or radians)         => transform: rotate(...)
 */
function applyRotation(node:any, rules:CssRules){
  const deg = normalizeRotation(node.rotation);
  if(deg == null) return;
  const rotateStr = `rotate(${deg.toFixed(3)}deg)`;
  rules.transform = rules.transform ? `${rules.transform} ${rotateStr}` : rotateStr;
  if(!rules.transformOrigin){
    rules.transformOrigin = 'center';
  }
  console.log('[css] rotation result', { id: node.id, rotation: deg });
}

/*
 * Figma -> CSS (applyText)
 * style.fontFamily/fontWeight/fontSize  => font-family/weight/size
 * style.lineHeightPx or lineHeight%     => line-height
 * style.letterSpacing (+unit)           => letter-spacing
 * textAlignHorizontal                   => text-align
 * textCase                              => text-transform
 * textDecoration                        => text-decoration
 * paragraphSpacing                      => margin-bottom
 * fills (SOLID)                         => color
 * default                               => white-space:pre-wrap, display:block
 */
function applyText(node:any, rules:CssRules){
  if(node.type !== 'TEXT') return;
  console.log('[css] text', { id: node.id, style: node.style });
  const style = node.style || {};
  if(style.fontFamily) rules.fontFamily = `"${style.fontFamily}"`;
  if(style.fontWeight) rules.fontWeight = String(style.fontWeight);
  if(typeof style.fontSize === 'number') rules.fontSize = px(style.fontSize);
  if(typeof style.lineHeightPx === 'number'){
    rules.lineHeight = px(style.lineHeightPx);
  } else if(typeof style.lineHeightPercentFontSize === 'number'){
    rules.lineHeight = `${style.lineHeightPercentFontSize.toFixed(2)}%`;
  }
  if(typeof style.letterSpacing === 'number'){
    if(style.letterSpacingUnit === 'PERCENT'){
      rules.letterSpacing = `${style.letterSpacing.toFixed(2)}%`;
    } else {
      rules.letterSpacing = px(style.letterSpacing);
    }
  }
  const textAlignHorizontal = node.textAlignHorizontal ?? style.textAlignHorizontal;
  if(textAlignHorizontal){
    rules.textAlign = translateTextAlign(textAlignHorizontal);
  }
  const textCase = node.textCase ?? style.textCase;
  if(textCase){
    const t = translateTextCase(textCase);
    if(t) rules.textTransform = t;
  }
  const textDecoration = node.textDecoration ?? style.textDecoration;
  if(textDecoration){
    const deco = translateTextDecoration(textDecoration);
    if(deco) rules.textDecoration = deco;
  }
  const textAlignVertical = node.textAlignVertical ?? style.textAlignVertical;
  if(textAlignVertical){
    const vertical = translateTextAlignVertical(textAlignVertical);
    if(vertical){
      rules.display = 'flex';
      rules.flexDirection = 'column';
      rules.justifyContent = vertical;
    }
  }
  const paragraphSpacing = typeof node.paragraphSpacing === 'number'
    ? node.paragraphSpacing
    : style.paragraphSpacing;
  const hasParagraphBreak = typeof node.characters === 'string' && node.characters.includes('\n');
  if(hasParagraphBreak && typeof paragraphSpacing === 'number' && paragraphSpacing > 0){
    rules.marginBottom = px(paragraphSpacing);
  }
  if(Array.isArray(node.fills)){
    const solid = node.fills.find((f:any)=>f.type==='SOLID' && f.visible!==false);
    if(solid) rules.color = colorToCss({ ...solid.color, a: solid.opacity ?? solid.color?.a ?? 1 });
  }
  const textAutoResize = style.textAutoResize;
  rules.whiteSpace = textAutoResize === 'WIDTH_AND_HEIGHT' ? 'pre' : 'pre-wrap';
  if(!rules.display) rules.display = 'block';
  console.log('[css] text result', { id: node.id, rules });
}

function translatePrimary(v:string){
  switch(v){
    case 'SPACE_BETWEEN': return 'space-between';
    case 'CENTER': return 'center';
    case 'MIN': return 'flex-start';
    case 'MAX': return 'flex-end';
  }
  return 'flex-start';
}
function translateCounter(v:string){
  switch(v){
    case 'CENTER': return 'center';
    case 'MIN': return 'flex-start';
    case 'MAX': return 'flex-end';
  }
  return 'stretch';
}

function translateTextAlign(value:string){
  switch(value){
    case 'CENTER': return 'center';
    case 'RIGHT': return 'right';
    case 'JUSTIFIED': return 'justify';
    default: return 'left';
  }
}

function translateTextCase(value:string){
  switch(value){
    case 'UPPER': return 'uppercase';
    case 'LOWER': return 'lowercase';
    case 'TITLE': return 'capitalize';
  }
  return '';
}

function translateTextDecoration(value:string){
  switch(value){
    case 'UNDERLINE': return 'underline';
    case 'STRIKETHROUGH': return 'line-through';
  }
  return '';
}

function applyImageScaleMode(fill:any, rules:CssRules){
  const mode = fill?.scaleMode;
  switch(mode){
    case 'FILL':
      rules.backgroundSize = 'cover';
      rules.backgroundRepeat = 'no-repeat';
      rules.backgroundPosition = 'center';
      break;
    case 'FIT':
      rules.backgroundSize = 'contain';
      rules.backgroundRepeat = 'no-repeat';
      rules.backgroundPosition = 'center';
      break;
    case 'TILE':{
      const scale = typeof fill.imageScale === 'number' && fill.imageScale > 0 ? fill.imageScale : 1;
      const pct = `${(scale*100).toFixed(2)}%`;
      rules.backgroundSize = `${pct} ${pct}`;
      rules.backgroundRepeat = 'repeat';
      rules.backgroundPosition = '0 0';
      break;
    }
    case 'CROP':
      rules.backgroundSize = 'cover';
      rules.backgroundRepeat = 'no-repeat';
      rules.backgroundPosition = 'center';
      break;
    default:
      rules.backgroundSize = rules.backgroundSize ?? 'cover';
      rules.backgroundRepeat = rules.backgroundRepeat ?? 'no-repeat';
      rules.backgroundPosition = rules.backgroundPosition ?? 'center';
  }
}

function blurString(radius:any){
  if(typeof radius !== 'number' || radius <= 0) return '';
  return `blur(${px(radius)})`;
}

function mergeFilter(existing:string|undefined, addition:string){
  if(!addition) return existing;
  return existing ? `${existing} ${addition}` : addition;
}

function normalizeRotation(value:any){
  if(typeof value !== 'number' || !Number.isFinite(value)) return null;
  const abs = Math.abs(value);
  const radThreshold = 2 * Math.PI + 1e-3;
  const deg = abs > 0 && abs <= radThreshold ? value * (180/Math.PI) : value;
  const normalized = ((deg % 360) + 360) % 360;
  if(normalized < 1e-3) return null;
  return deg;
}

function translateTextAlignVertical(value:string){
  switch(value){
    case 'TOP': return 'flex-start';
    case 'CENTER': return 'center';
    case 'BOTTOM': return 'flex-end';
  }
  return '';
}

function mergeShadow(existing:string|undefined, next:string){
  if(!existing) return next;
  return `${existing}, ${next}`;
}
