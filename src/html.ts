
export function openHtmlDoc(title='Figma Export'){
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8"/>',
    '  <meta name="viewport" content="width=device-width, initial-scale=1"/>',
    `  <title>${title}</title>`,
    '  <link rel="preconnect" href="https://fonts.googleapis.com"/>',
    '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>',
    '  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"/>',
    '  <link rel="stylesheet" href="styles.css"/>',
    '  <style>html,body{margin:0;padding:0;background:#111;font-family:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}*,*::before,*::after{box-sizing:border-box;}img{max-width:100%;display:block;}</style>',
    '</head>',
    '<body>',
  ].join('\n');
}
export function closeHtmlDoc(){ return ['</body>','</html>'].join('\n'); }
