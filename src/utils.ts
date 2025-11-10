
export const px = (n: number|undefined|null) => typeof n === 'number'
  ? `${Number.isInteger(n) ? n : Number(n.toFixed(2))}px`
  : 'auto';

export function clamp(n:number, lo:number, hi:number){ return Math.max(lo, Math.min(hi, n)); }

export function fourCornerRadius(node:any){
  const r = node?.cornerRadius;
  const cr = node?.rectangleCornerRadii;
  if(Array.isArray(cr) && cr.length === 4){
    return cr.map(v=>`${v}px`).join(' ');
  }
  if(typeof r === 'number') return `${r}px`;
  return '0';
}

export function colorToCss(c:any, opacityOverride?: number){
  // Figma colors are in 0..1
  const r = clamp(Math.round((c.r ?? 0)*255),0,255);
  const g = clamp(Math.round((c.g ?? 0)*255),0,255);
  const b = clamp(Math.round((c.b ?? 0)*255),0,255);
  const a = typeof opacityOverride === 'number' ? opacityOverride : (c.a ?? 1);
  if(a >= 1) return `rgb(${r} ${g} ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

function gradientStopsToCss(stops:any[]){
  if(!Array.isArray(stops) || !stops.length) return '';
  return stops.map((s:any)=>{
    const col = colorToCss(s.color);
    const pos = Math.round((s.position ?? 0)*100);
    return `${col} ${pos}%`;
  }).join(', ');
}

export function linearGradientToCss(paint:any){
  const stops = gradientStopsToCss(paint.gradientStops);
  if(!stops) return '';
  const h = paint.gradientHandlePositions;
  let angle = 0;
  if(Array.isArray(h) && h.length>=2){
    const dx = (h[1].x - h[0].x);
    const dy = (h[1].y - h[0].y);
    angle = Math.atan2(dy, dx) * 180/Math.PI;
  }
  return `linear-gradient(${angle.toFixed(2)}deg, ${stops})`;
}

export function radialGradientToCss(paint:any){
  const stops = gradientStopsToCss(paint.gradientStops);
  if(!stops) return '';
  const h = paint.gradientHandlePositions;
  let cx = 0.5;
  let cy = 0.5;
  let radius = '';
  if(Array.isArray(h) && h.length>=2){
    cx = clamp(h[0]?.x ?? 0.5, 0, 1);
    cy = clamp(h[0]?.y ?? 0.5, 0, 1);
    const dx = (h[1]?.x ?? cx) - cx;
    const dy = (h[1]?.y ?? cy) - cy;
    const r = Math.sqrt(dx*dx + dy*dy);
    if(r > 0){
      radius = `${(r*100).toFixed(2)}%`;
    }
  }
  const pos = `at ${(cx*100).toFixed(2)}% ${(cy*100).toFixed(2)}%`;
  const size = radius ? radius : 'closest-side';
  return `radial-gradient(circle ${size} ${pos}, ${stops})`;
}

export function angularGradientToCss(paint:any){
  const stops = gradientStopsToCss(paint.gradientStops);
  if(!stops) return '';
  const h = paint.gradientHandlePositions;
  let angle = 0;
  let cx = 0.5;
  let cy = 0.5;
  if(Array.isArray(h) && h.length>=2){
    const dx = (h[1].x - h[0].x);
    const dy = (h[1].y - h[0].y);
    angle = Math.atan2(dy, dx) * 180/Math.PI;
    cx = clamp(h[0]?.x ?? 0.5, 0, 1);
    cy = clamp(h[0]?.y ?? 0.5, 0, 1);
  }
  return `conic-gradient(from ${angle.toFixed(2)}deg at ${(cx*100).toFixed(2)}% ${(cy*100).toFixed(2)}%, ${stops})`;
}

export function slugify(value: string){
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'node';
}

export function escapeHtml(s: string){
  return s.replace(/[&<>"']/g, (c)=>(
    { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c as '&'|'<'|'>'|'"'|"'"]
  ));
}
