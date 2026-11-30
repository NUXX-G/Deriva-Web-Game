// =====================================================================
//  Informe técnico para issues: versión, entorno, partida y últimos errores
// =====================================================================
export const VERSION = typeof __DERIVA_VERSION__ !== 'undefined' ? __DERIVA_VERSION__ : 'dev';
export const BUILD = typeof __DERIVA_BUILD__ !== 'undefined' ? __DERIVA_BUILD__ : '';

const errors = [];
function push(msg) {
  errors.push(`[${new Date().toISOString().slice(11, 19)}] ${String(msg).slice(0, 300)}`);
  if (errors.length > 12) errors.shift();
}
window.addEventListener('error', (e) => push((e.message || 'error') + (e.filename ? ` @ ${e.filename.split('/').pop()}:${e.lineno}` : '')));
window.addEventListener('unhandledrejection', (e) => push('promesa: ' + (e.reason?.message || e.reason)));
const origError = console.error;
console.error = (...a) => { push(a.map((x) => (x && x.message) || String(x)).join(' ')); origError.apply(console, a); };

function gpu() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return 'sin WebGL';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return `${r} (${gl instanceof WebGL2RenderingContext ? 'WebGL2' : 'WebGL1'})`;
  } catch { return 'desconocida'; }
}

export function buildReport(extra = {}) {
  const lines = [
    `Versión: ${VERSION} (compilado ${BUILD.slice(0, 16).replace('T', ' ')})`,
    `Navegador: ${navigator.userAgent}`,
    `Pantalla: ${innerWidth}x${innerHeight} @${devicePixelRatio}x · Tarjeta gráfica: ${gpu()}`,
    `Calidad: ${['baja', 'media', 'alta'][+(localStorage.getItem('deriva.quality') ?? 1)] || '?'}`,
  ];
  for (const k in extra) lines.push(`${k}: ${extra[k]}`);
  lines.push('Últimos errores:', errors.length ? errors.join('\n') : '(ninguno)');
  return lines.join('\n');
}

export async function copyReport(extra, toast) {
  const text = buildReport(extra);
  try { await navigator.clipboard.writeText(text); toast('Informe técnico copiado: pégalo en el issue de GitHub', true); }
  catch { prompt('Copia este informe y pégalo en el issue:', text); }
  return text;
}
