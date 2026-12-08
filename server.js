// DISTORTED DOWNLOADER backend — Node.js + yt-dlp
// Supports public video URLs recognized by yt-dlp. Does not bypass DRM,
// private accounts, login walls, or platform access controls.
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');
const dns = require('dns').promises;
const net = require('net');
const { spawn } = require('child_process');
const crypto = require('crypto');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DOWNLOAD_DIR = path.join(ROOT, 'downloads');
fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
app.use(cors());
app.use(express.json({ limit: '20kb' }));
app.use(express.static(ROOT, { extensions: ['html'] }));

const jobs = new Map();
const MAX_JOBS = 3;
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const p = address.split('.').map(Number);
    return p[0] === 10 || p[0] === 127 || p[0] === 0 ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || p[0] >= 224;
  }
  if (family === 6) {
    const a = address.toLowerCase();
    return a === '::1' || a === '::' || a.startsWith('fc') ||
      a.startsWith('fd') || a.startsWith('fe80:') || a.startsWith('::ffff:127.');
  }
  return true;
}
async function validatePublicHttps(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error('Enter a valid video URL.'); }
  if (u.protocol !== 'https:') throw new Error('Only HTTPS links are accepted.');
  if (u.username || u.password) throw new Error('Links containing credentials are not accepted.');
  if (!u.hostname || u.hostname === 'localhost' || u.hostname.endsWith('.local')) throw new Error('That host is not allowed.');
  const records = await dns.lookup(u.hostname, { all: true, verbatim: true }).catch(() => []);
  if (!records.length || records.some(r => isPrivateAddress(r.address))) throw new Error('The link host could not be verified as public.');
  return u.toString();
}
function runYtDlp(args, onData) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.YT_DLP_PATH || 'yt-dlp', args, { windowsHide: true });
    let stdout = '', stderr = '';
    child.stdout.on('data', d => { stdout += d.toString(); if (onData) onData(d.toString()); });
    child.stderr.on('data', d => { const s=d.toString(); stderr += s; if(onData) onData(s); });
    child.on('error', err => reject(new Error(`Could not start yt-dlp: ${err.message}`)));
    child.on('close', code => code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr.trim().slice(-900) || `yt-dlp exited with code ${code}`)));
  });
}
function getHeights(info) {
  const set = new Set();
  for (const f of (info.formats || [])) if (f.height && f.vcodec !== 'none') set.add(Number(f.height));
  if (!set.size && info.height) set.add(Number(info.height));
  return [...set].filter(Number.isFinite).sort((a,b)=>a-b);
}
app.post('/api/analyze', async (req, res) => {
  try {
    const url = await validatePublicHttps(req.body?.url);
    const { stdout } = await runYtDlp(['--no-playlist', '--no-warnings', '--dump-single-json', '--skip-download', url]);
    const info = JSON.parse(stdout);
    res.json({
      id: info.id, title: info.title, uploader: info.uploader || info.channel,
      channel: info.channel, thumbnail: info.thumbnail, duration: info.duration,
      view_count: info.view_count, extractor: info.extractor_key || info.extractor,
      qualities: getHeights(info)
    });
  } catch (err) { res.status(400).json({ error: err.message || 'Could not analyze this link.' }); }
});
app.post('/api/download', async (req, res) => {
  try {
    if ([...jobs.values()].filter(j => j.state === 'running').length >= MAX_JOBS) {
      return res.status(429).json({ error: 'Download queue is full. Try again shortly.' });
    }
    const url = await validatePublicHttps(req.body?.url);
    const quality = Number(req.body?.quality);
    if (!Number.isInteger(quality) || quality < 144 || quality > 4320) return res.status(400).json({ error: 'Choose a valid video quality.' });
    const mode = req.body?.mode === 'audio' ? 'audio' : 'video';
    const format = req.body?.format === 'webm' ? 'webm' : 'mp4';
    const id = crypto.randomUUID();
    const output = path.join(DOWNLOAD_DIR, `${id}.%(ext)s`);
    const args = ['--no-playlist', '--newline', '--no-warnings', '--restrict-filenames', '-o', output];
    if (mode === 'audio') {
      args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
    } else {
      args.push('-f', `bv*[height<=${quality}]+ba/b[height<=${quality}]/b`, '--merge-output-format', format);
    }
    args.push(url);
    const job = { id, state: 'running', status: 'Starting download', progress: 0, filename: null, filePath: null, createdAt: Date.now() };
    jobs.set(id, job);
    const child = spawn(process.env.YT_DLP_PATH || 'yt-dlp', args, { windowsHide: true });
    let stderr = '';
    child.stdout.on('data', data => {
      const text = data.toString();
      const match = text.match(/\[download\]\s+([\d.]+)%/);
      if (match) job.progress = Math.min(99, Number(match[1]));
      if (text.includes('Merging') || text.includes('Post-process')) job.status = 'Finalizing video';
      else if (match) job.status = 'Downloading';
    });
    child.stderr.on('data', data => { stderr = (stderr + data.toString()).slice(-1500); });
    child.on('error', err => { job.state='error'; job.status='Download failed'; job.error=err.message; });
    child.on('close', code => {
      if (code !== 0) { job.state='error'; job.status='Download failed'; job.error=stderr.trim().slice(-700) || `yt-dlp exited with code ${code}`; return; }
      const candidates = fs.readdirSync(DOWNLOAD_DIR).filter(name => name.startsWith(id + '.'));
      if (!candidates.length) { job.state='error'; job.error='The download finished but no output file was found.'; return; }
      job.filePath = path.join(DOWNLOAD_DIR, candidates[0]);
      job.filename = candidates[0].slice(id.length + 1);
      job.state='finished'; job.status='Download complete'; job.progress=100;
    });
    res.json({ jobId: id });
  } catch (err) { res.status(400).json({ error: err.message || 'Could not start download.' }); }
});
app.get('/api/progress/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Download job not found.' });
  res.json({ state: job.state, status: job.status, progress: job.progress, filename: job.filename, error: job.error });
});
app.get('/api/file/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job || job.state !== 'finished' || !job.filePath || !fs.existsSync(job.filePath)) return res.status(404).json({ error: 'Downloaded video is not ready.' });
  res.download(job.filePath, job.filename || 'distorted-video', err => { if (err) console.error('File transfer failed:', err.message); });
});
setInterval(() => {
  const cutoff = Date.now() - MAX_AGE_MS;
  for (const [id, job] of jobs) if (job.createdAt < cutoff && job.state !== 'running') {
    if (job.filePath && fs.existsSync(job.filePath)) fs.unlink(job.filePath, () => {});
    jobs.delete(id);
  }
}, 30 * 60 * 1000).unref();

app.listen(PORT, '0.0.0.0', () => console.log(`DISTORTED DOWNLOADER running on port ${PORT}`));
