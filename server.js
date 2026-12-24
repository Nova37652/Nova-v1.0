const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { OPENAI_API_KEY: KEY, NOVA_PASSWORD: PASS, PORT = 3000, DAILY_LIMIT = 200 } = process.env;
const MODEL = process.env.OPENAI_MODEL || 'gpt-6.2-sol';
const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-flare';
const hits = new Map(); let day = '', used = 0;

const send = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
const safe = v => { try { return decodeURIComponent(v || ''); } catch { return ''; } };
const hash = v => crypto.createHash('sha256').update(String(v || '')).digest();

async function openai(route, body) {
  const r = await fetch('https://api.openai.com/v1/' + route, { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) { console.error(d.error); throw new Error(d.error?.message || 'AI request failed'); }
  return d;
}
function toInput(messages) {
  return messages.slice(-20).filter(m => m.text || m.files).map(m => {
    if (m.role === 'assistant') return { role: 'assistant', content: String(m.text) };
    const content = [{ type: 'input_text', text: String(m.text || '') }];
    for (const f of m.files || []) {
      if (f.text !== undefined) content.push({ type: 'input_text', text: 'File ' + f.name + ':\n' + f.text });
      else if (/^data:image\//.test(f.data)) content.push({ type: 'input_image', image_url: f.data });
      else content.push({ type: 'input_file', filename: f.name, file_data: f.data });
    }
    return { role: 'user', content };
  });
}
const RULES = {
  chat: 'You are Nova, a helpful and honest assistant.',
  code: 'You are Nova Code. Write and debug code. Put code in triple-backtick blocks. For websites and games, return one complete HTML file in an html block.',
  prompt: 'Write very detailed, ready-to-paste AI prompts. Put the prompt in one triple-backtick text block.',
  research: 'Search the web. Give a short answer, key findings and gaps. Cite links and never invent sources.',
  sources: 'Search the web and list only credible sources: peer-reviewed, government, university, major reference or established news. Never invent links. Say why each is credible.'
};
async function api(name, body) {
  if (name === 'image') {
    const d = await openai('images/generations', { model: IMAGE_MODEL, prompt: String(body.prompt) });
    return { url: 'data:image/png;base64,' + d.data[0].b64_json };
  }
  const request = { model: MODEL, instructions: RULES[name], input: toInput(body.messages), store: false };
  if (name === 'research' || name === 'sources') { request.tools = [{ type: 'web_search' }]; request.tool_choice = 'required'; }
  if (body.think) request.reasoning = { effort: 'high' };
  const d = await openai('responses', request);
  return { text: d.output.flatMap(o => o.content || []).map(c => c.text || '').join('') };
}
http.createServer((req, res) => {
  if (req.method === 'GET') {
    if (req.url.split('?')[0] !== '/') return send(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return fs.createReadStream(path.join(__dirname, 'public', 'index.html')).pipe(res);
  }
  const name = req.url.replace('/api/', '');
  if (req.method !== 'POST' || !(name === 'image' || Object.hasOwn(RULES, name))) return send(res, 404, { error: 'Not found' });
  if (!KEY || !PASS) return send(res, 500, { error: 'Set OPENAI_API_KEY and NOVA_PASSWORD on the server.' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').pop().trim();
  const now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 15) return send(res, 429, { error: 'Too many requests. Wait a minute.' });
  hits.set(ip, [...recent, now]);
  if (!crypto.timingSafeEqual(hash(safe(req.headers['x-nova-password'])), hash(PASS))) return send(res, 401, { error: 'Wrong Nova password.' });
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 15e6) req.destroy(); });
  req.on('end', async () => {
    const today = new Date().toDateString();
    if (today !== day) { day = today; used = 0; }
    if (++used > Number(DAILY_LIMIT)) return send(res, 429, { error: 'Daily limit reached.' });
    try { send(res, 200, await api(name, JSON.parse(raw))); }
    catch (e) { console.error(e.message); send(res, 502, { error: e.message }); }
  });
}).listen(PORT, () => console.log('Nova is running at http://localhost:' + PORT));
