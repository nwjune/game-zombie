import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CLOUDFLARED = path.join(ROOT, 'tools', 'cloudflared.exe');

const PORT = Number(process.env.PORT || 3002);
const HEALTH_PATH = process.env.HEALTH_PATH || '/api/health';
const PLAY_PATH = process.env.PLAY_PATH || '/play';
const OPEN_PATH = process.env.OPEN_PATH || '/board';

function checkLocalServer() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${PORT}${HEALTH_PATH}`, { timeout: 2000 }, (res) => {
      res.resume();
      resolve((res.statusCode ?? 500) < 500);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

function registerTunnelUrl(url) {
  return new Promise((resolve) => {
    const payload = JSON.stringify({ url });
    const req = http.request(
      `http://127.0.0.1:${PORT}/api/tunnel-url`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 2000,
      },
      (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 400);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end(payload);
  });
}

function copyToClipboard(text) {
  try {
    const clip = spawn('cmd.exe', ['/c', 'clip'], { stdio: ['pipe', 'ignore', 'ignore'] });
    clip.stdin.end(text, 'utf8');
  } catch {
    // ignore clipboard failure
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function checkDohA(hostname) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(
      `https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=A`,
      { signal: controller.signal }
    );
    if (!res.ok) return { reachable: false, resolved: false };
    const data = await res.json();
    const hasRecord =
      data?.Status === 0 &&
      Array.isArray(data?.Answer) &&
      data.Answer.some((a) => a.type === 1 || a.type === 5 || a.type === 28);
    return { reachable: true, resolved: hasRecord };
  } catch {
    return { reachable: false, resolved: false };
  } finally {
    clearTimeout(timer);
  }
}

function checkPublicHealth(tunnelUrl) {
  return new Promise((resolve) => {
    const req = https.get(`${tunnelUrl}${HEALTH_PATH}`, { timeout: 4000 }, (res) => {
      res.resume();
      resolve((res.statusCode ?? 500) < 500);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForTunnelReady(tunnelUrl, isCancelled) {
  console.log('[2/3] 외부 주소 DNS 전파 확인 중입니다...');
  const hostname = new URL(tunnelUrl).hostname;

  let dohPropagated = false;
  let dohUnreachableCount = 0;

  for (let i = 0; i < 12; i++) {
    if (isCancelled()) return { healthy: false, dohPropagated: false };
    const { reachable, resolved } = await checkDohA(hostname);
    if (resolved) {
      dohPropagated = true;
      break;
    }
    if (!reachable) {
      dohUnreachableCount += 1;
      if (dohUnreachableCount >= 2) {
        // DoH 접근이 막힌 환경에서는 로컬 DNS 오염을 피하기 위해 잠시 대기 후 진행
        await sleep(5000);
        break;
      }
    } else {
      dohUnreachableCount = 0;
    }
    await sleep(1500);
  }

  if (isCancelled()) return { healthy: false, dohPropagated };

  if (dohPropagated) {
    // 글로벌 DoH 전파 직후 로컬 재귀 DNS 전파 여유 시간
    await sleep(1500);
    for (let i = 0; i < 3; i++) {
      if (isCancelled()) return { healthy: false, dohPropagated };
      if (await checkPublicHealth(tunnelUrl)) {
        return { healthy: true, dohPropagated };
      }
      await sleep(2000);
    }
  }

  return { healthy: false, dohPropagated };
}

function openBrowser(url) {
  try {
    spawn('cmd.exe', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  } catch {
    // ignore browser open failure
  }
}

function runTunnelAttempt(protocol, isFallback) {
  return new Promise((resolve) => {
    const label = protocol.toUpperCase();
    console.log(
      isFallback
        ? `[재시도] ${label} 프로토콜로 전환해 연결 중입니다...`
        : `[1/3] 외부 HTTPS 터널 연결 중입니다 (${label} 우선)...`
    );

    const child = spawn(
      CLOUDFLARED,
      ['tunnel', '--url', `http://127.0.0.1:${PORT}`, '--protocol', protocol],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    let tunnelUrl = null;
    let announced = false;
    let registered = false;
    let childExited = false;
    let certErrorCount = 0;
    let settled = false;
    const recentLogs = [];

    const finishAttempt = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);
      resolve(result);
    };

    const fallbackTimer = !isFallback
      ? setTimeout(() => {
          if (!announced) {
            try {
              child.kill();
            } catch {
              // ignore
            }
            finishAttempt({ ok: false, reason: 'timeout', recentLogs });
          }
        }, 12000)
      : null;

    const announce = async () => {
      if (announced || !tunnelUrl) return;
      announced = true;
      clearTimeout(fallbackTimer);

      const ready = await waitForTunnelReady(tunnelUrl, () => childExited);
      if (childExited) return;

      await registerTunnelUrl(tunnelUrl);

      const mobileUrl = `${tunnelUrl}${PLAY_PATH}`;
      const localOpenUrl = `http://127.0.0.1:${PORT}${OPEN_PATH}`;

      copyToClipboard(mobileUrl);
      if (process.env.NO_OPEN_BROWSER !== '1') {
        openBrowser(localOpenUrl);
      }

      console.log(`\n[3/3] 터널 연결 완료! (${label} · LTE / 5G / Wi-Fi 무관 접속 가능)\n`);
      console.log('==================================================');
      console.log(`  기본 주소     : ${tunnelUrl}`);
      console.log(`  모바일 접속   : ${mobileUrl}`);
      console.log(`  로컬 전광판   : ${localOpenUrl}`);
      console.log('==================================================');
      console.log('  * 모바일 접속 주소가 클립보드에 복사되었습니다.');
      console.log('  * 로컬 전광판의 QR과 접속 주소도 외부 주소로 자동 갱신됩니다.');
      if (!ready.healthy) {
        console.log('  * PC DNS 반영이 늦더라도 스마트폰(LTE/5G) QR 접속은 정상 동작할 수 있습니다.');
      }
      console.log('  * 이 창을 닫으면 외부 접속이 종료됩니다. (종료: Ctrl+C)\n');
    };

    const handleChunk = (chunk) => {
      const text = chunk.toString('utf8');
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) {
          recentLogs.push(line.trim());
          if (recentLogs.length > 12) recentLogs.shift();
        }
      }
      if (!tunnelUrl) {
        const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
        if (match) {
          tunnelUrl = match[0];
          if (registered) void announce();
        }
      }
      if (!registered && text.includes('Registered tunnel connection')) {
        registered = true;
        if (tunnelUrl) void announce();
      }
      if (text.includes('x509: certificate signed by unknown authority')) {
        certErrorCount += 1;
        if (certErrorCount === 1) {
          console.error(
            `[!] ${label} 연결에서 인증서 검증 오류(x509)가 감지되었습니다. (기관 방화벽 SSL 검사 또는 백신 HTTPS 검사)`
          );
        }
        if (!isFallback && certErrorCount >= 2) {
          try {
            child.kill();
          } catch {
            // ignore
          }
          finishAttempt({ ok: false, reason: 'x509', recentLogs });
        }
        return;
      }
      if (text.includes('failed to request quick Tunnel')) {
        console.error('[TUNNEL ERROR]', text.trim());
      }
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', handleChunk);

    child.on('exit', (code) => {
      childExited = true;
      if (announced) {
        finishAttempt({ ok: true, code: code ?? 0 });
        return;
      }
      const joined = recentLogs.join('\n');
      if (joined.includes('status 429')) {
        finishAttempt({ ok: false, reason: '429', recentLogs });
      } else {
        finishAttempt({ ok: false, reason: `exit:${code}`, recentLogs });
      }
    });

    const cleanup = async () => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      await registerTunnelUrl(null);
      process.exit(0);
    };
    process.once('SIGINT', () => void cleanup());
    process.once('SIGTERM', () => void cleanup());
  });
}

const CLOUDFLARED_URL =
  'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';

async function ensureCloudflared() {
  if (fs.existsSync(CLOUDFLARED)) {
    return true;
  }

  console.log('[0/3] tools\\cloudflared.exe가 없어 공식 바이너리를 자동 다운로드합니다...');
  const tmpPath = `${CLOUDFLARED}.tmp`;
  try {
    fs.mkdirSync(path.dirname(CLOUDFLARED), { recursive: true });
    const res = await fetch(CLOUDFLARED_URL, { redirect: 'follow' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, CLOUDFLARED);
    console.log('[0/3] tools\\cloudflared.exe 다운로드 완료.\n');
    return true;
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    const msg = err instanceof Error ? err.message : String(err);
    console.error(
      `\n[ERROR] tools\\cloudflared.exe 자동 다운로드에 실패했습니다. (${msg})\n` +
        '        인터넷 연결이나 기관 방화벽/GitHub 차단 여부를 확인하거나,\n' +
        '        아래 주소에서 직접 받아 tools\\cloudflared.exe 로 저장해 주세요:\n' +
        `        ${CLOUDFLARED_URL}\n`
    );
    return false;
  }
}

async function main() {
  console.log('==================================================');
  console.log('  ZOMBIE GAME -> MOBILE HTTPS TUNNEL');
  console.log('==================================================\n');

  const readyExe = await ensureCloudflared();
  if (!readyExe) {
    process.exit(1);
  }

  const alive = await checkLocalServer();
  if (!alive) {
    console.log(`[!] 포트 ${PORT} 로컬 서버가 아직 실행 중이지 않습니다.`);
    console.log('    먼저 start-zombie.bat 으로 게임 서버를 켠 뒤 다시 실행해 주세요.\n');
    process.exit(1);
  }

  const first = await runTunnelAttempt('quic', false);
  if (first.ok) {
    process.exit(first.code ?? 0);
  }
  if (first.reason === '429') {
    console.error(
      '\n[!] Cloudflare 무료 터널 발급 요청 제한(429)에 걸렸습니다.\n' +
        '    이미 열려 있는 터널 창이 있다면 그대로 사용하시고,\n' +
        '    새로 발급받으려면 1~2분 뒤 다시 실행해 주세요.\n'
    );
    process.exit(1);
  }

  const second = await runTunnelAttempt('http2', true);
  if (second.ok) {
    process.exit(second.code ?? 0);
  }

  const joined = (second.recentLogs ?? []).join('\n');
  if (second.reason === '429' || joined.includes('status 429')) {
    console.error(
      '\n[!] Cloudflare 무료 터널 발급 요청 제한(429)에 걸렸습니다. 1~2분 뒤 다시 실행해 주세요.\n'
    );
  } else if (joined.includes('x509: certificate signed by unknown authority')) {
    console.error(
      '\n[!] QUIC과 HTTP/2 모두 기관 방화벽/백신의 SSL 인증서 검사로 차단되었습니다.\n' +
        '    백신의 HTTPS 검사 기능을 끄거나 스마트폰 핫스팟으로 연결해 실행해 주세요.\n'
    );
  } else {
    console.error(`\n[ERROR] 터널 연결에 실패했습니다. (${second.reason})`);
    if (joined) console.error(joined);
  }
  process.exit(1);
}

main();
