const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn, execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(PROJECT_ROOT, 'backend');
const LOCAL_API_TOKEN_FILE = path.join(BACKEND_DIR, '.ofinance_api_token');

let desktopApiToken = (process.env.OFINANCE_API_TOKEN || '').trim() || null;

let mainWindow = null;
let backendProcess = null;
let favaProcess = null;

/**
 * Read persisted backend API token (0600) written by FastAPI or a prior Electron launch.
 */
function readPersistedApiToken() {
  try {
    if (fs.existsSync(LOCAL_API_TOKEN_FILE)) {
      const token = fs.readFileSync(LOCAL_API_TOKEN_FILE, 'utf8').trim();
      if (token) return token;
    }
  } catch (err) {
    console.warn('[Desktop Main] Unable to read persisted API token file:', err.message);
  }
  return null;
}

/**
 * Persist generated API token to backend/.ofinance_api_token (mode 0600) so subsequent
 * Electron launches reusing the same backend process share the exact token.
 */
function persistApiToken(token) {
  try {
    fs.writeFileSync(LOCAL_API_TOKEN_FILE, token, { encoding: 'utf8', mode: 0o600 });
    fs.chmodSync(LOCAL_API_TOKEN_FILE, 0o600);
  } catch (err) {
    console.warn('[Desktop Main] Unable to persist API token file:', err.message);
  }
}

/**
 * Check whether port 8000 is active/listening
 */
function isPort8000Listening() {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(400);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(8000, '127.0.0.1');
  });
}

/**
 * Poll http://127.0.0.1:8000/healthz every 250ms, max 15s timeout (60 retries)
 */
function waitForBackendHealth(timeoutMs = 15000, intervalMs = 250) {
  const startTime = Date.now();
  return new Promise((resolve) => {
    const check = () => {
      const req = http.get('http://127.0.0.1:8000/healthz', (res) => {
        if (res.statusCode === 200) {
          resolve(true);
        } else if (Date.now() - startTime >= timeoutMs) {
          resolve(false);
        } else {
          setTimeout(check, intervalMs);
        }
      });

      req.on('error', () => {
        if (Date.now() - startTime >= timeoutMs) {
          resolve(false);
        } else {
          setTimeout(check, intervalMs);
        }
      });

      req.setTimeout(1000, () => {
        req.destroy();
        if (Date.now() - startTime >= timeoutMs) {
          resolve(false);
        } else {
          setTimeout(check, intervalMs);
        }
      });
    };

    check();
  });
}

/**
 * Spawn local FastAPI Uvicorn backend process if not already running on port 8000
 */
async function startBackendProcess() {
  const isRunning = await isPort8000Listening();
  if (isRunning) {
    if (!desktopApiToken) {
      const persistedToken = readPersistedApiToken();
      if (persistedToken) {
        desktopApiToken = persistedToken;
        console.log('[Desktop Main] Backend port 8000 already active. Adopted persisted token from backend/.ofinance_api_token.');
      } else {
        console.warn(
          '[Desktop Main] Backend port 8000 already active, but neither OFINANCE_API_TOKEN nor backend/.ofinance_api_token was found. Skipping random token generation to avoid auth mismatch.'
        );
      }
    } else {
      console.log('[Desktop Main] Backend port 8000 already active. Reusing running process with configured OFINANCE_API_TOKEN.');
    }
    return;
  }

  if (!desktopApiToken) {
    desktopApiToken = crypto.randomBytes(32).toString('hex');
    persistApiToken(desktopApiToken);
  }

  console.log('[Desktop Main] Launching FastAPI backend process...');
  backendProcess = spawn(
    'python3',
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'],
    {
      cwd: BACKEND_DIR,
      stdio: 'ignore',
      detached: false,
      env: {
        ...process.env,
        APP_ENV: process.env.APP_ENV || 'desktop',
        OFINANCE_API_TOKEN: desktopApiToken,
      },
    }
  );

  backendProcess.on('error', (err) => {
    console.error('[Desktop Main] Failed to spawn backend process:', err.message);
  });
}

/**
 * Check whether port 5000 is active/listening
 */
function isPort5000Listening() {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(400);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(5000, '127.0.0.1');
  });
}

/**
 * Check whether fava CLI executable is installed in PATH
 */
function isFavaInstalled() {
  try {
    execSync('which fava', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Spawn Fava web daemon sub-process if installed and port 5000 is available
 */
async function startFavaProcess() {
  if (!isFavaInstalled()) {
    console.log('[Desktop Main] fava CLI not found on system PATH. Skipping Fava daemon.');
    return;
  }

  const isRunning = await isPort5000Listening();
  if (isRunning) {
    console.log('[Desktop Main] Fava port 5000 already active. Reusing running daemon.');
    return;
  }

  const ledgerPath = path.join(PROJECT_ROOT, 'ledger', 'main.beancount');

  console.log('[Desktop Main] Launching Fava web daemon sub-process on 127.0.0.1:5000...');
  favaProcess = spawn(
    'fava',
    ['-H', '127.0.0.1', '-p', '5000', ledgerPath],
    {
      cwd: PROJECT_ROOT,
      stdio: 'ignore',
      detached: false,
    }
  );

  favaProcess.on('error', (err) => {
    console.error('[Desktop Main] Failed to spawn Fava daemon process:', err.message);
  });
}

/**
 * Terminate backend and Fava sub-processes cleanly
 */
function terminateBackendProcess() {
  if (backendProcess && !backendProcess.killed) {
    console.log('[Desktop Main] Gracefully terminating backend process...');
    backendProcess.kill('SIGTERM');
    backendProcess = null;
  }
  if (favaProcess && !favaProcess.killed) {
    console.log('[Desktop Main] Gracefully terminating Fava daemon process...');
    favaProcess.kill('SIGTERM');
    favaProcess = null;
  }
}

/**
 * Verify navigation target is strictly localhost loopback
 */
const ALLOWED_SELFSIGNED_PORTS = new Set(
  (process.env.OFINANCE_ALLOWED_SELFSIGNED_PORTS || '5055')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
);

function isLocalhostUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

function isAllowedSelfSignedCertUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    const isLoopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    if (!isLoopback || parsed.protocol !== 'https:') return false;
    const port = parsed.port || '443';
    return ALLOWED_SELFSIGNED_PORTS.has(port);
  } catch {
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 1200,
    minHeight: 720,
    backgroundColor: '#020617',
    title: 'O-Finance Workstation',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  // Remove default window menu bar
  mainWindow.setMenu(null);

  // Security Constitution Invariant: Intercept all external navigations outside 127.0.0.1 / localhost
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isLocalhostUrl(url)) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) {
        shell.openExternal(url);
      }
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!isLocalhostUrl(url) && isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  loadAppContent();
}

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Zero-Terminal Supervisor: Allow self-signed certificates ONLY for loopback HTTPS on whitelisted
// gateway ports (default 5055 for IBKR Client Portal). Strictly deny all other ports and hosts.
// Registered once at module top level to prevent duplicate listeners across multiple windows.
app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
  if (isAllowedSelfSignedCertUrl(url)) {
    event.preventDefault();
    callback(true);
  } else {
    callback(false);
  }
});

async function loadAppContent() {
  const targetUrl = process.env.OFINANCE_DESKTOP_URL || 'http://127.0.0.1:8000/';
  const fallbackFile = path.join(__dirname, '../dist/index.html');

  console.log('[Desktop Main] Polling backend health on http://127.0.0.1:8000/healthz...');
  const isHealthy = await waitForBackendHealth(15000, 250);

  if (isHealthy) {
    console.log(`[Desktop Main] Backend healthy. Loading URL: ${targetUrl}`);
    try {
      await mainWindow.loadURL(targetUrl);
      return;
    } catch (err) {
      console.error('[Desktop Main] Failed to load target URL:', err.message);
    }
  } else {
    console.warn('[Desktop Main] Backend health probe timed out or failed. Falling back to local dist/index.html');
  }

  try {
    await mainWindow.loadFile(fallbackFile);
  } catch (err) {
    console.error('[Desktop Main] Failed to load fallback file:', err.message);
  }
}

ipcMain.on('ofinance:get-api-token-sync', (event) => {
  const senderUrl = (event.senderFrame && event.senderFrame.url) || '';
  if (isLocalhostUrl(senderUrl) || senderUrl.startsWith('file://')) {
    event.returnValue = desktopApiToken;
  } else {
    event.returnValue = null;
  }
});

app.whenReady().then(async () => {
  await startBackendProcess();
  await startFavaProcess();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('will-quit', () => {
  terminateBackendProcess();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
