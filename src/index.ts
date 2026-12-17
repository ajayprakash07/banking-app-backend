import express, { type NextFunction, type Request, type Response } from "express";
import { prisma } from "./db.js";
import utilRoutesFunction from "./routes/util.routes.js"

const app = express();

app.use(express.json());

function formatUptime(seconds: number): string {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return [h && `${h}h`, m && `${m}m`, `${rem}s`].filter(Boolean).join(" ");
}

app.get("/health", async (req: Request, res: Response) => {
  const start = performance.now();
  let dbOk = true;

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbOk = false;
  }

  const latencyMs = Math.round(performance.now() - start);
  const status = dbOk ? "ok" : "degraded";
  const httpCode = dbOk ? 200 : 503;

  const payload = {
    status,
    database: dbOk ? "connected" : "unreachable",
    latencyMs,
    uptime: formatUptime(process.uptime()),
    time: new Date().toISOString(),
  };

  res.set("Cache-Control", "no-store");

  if (!req.accepts("html")) {
    return res.status(httpCode).json(payload);
  }

  const accent = dbOk ? "var(--green)" : "var(--red)";
  const headline = dbOk ? "All<br /><em>good.</em>" : "System<br /><em>degraded.</em>";

  const rows: [string, string][] = [
    ["status", payload.status],
    ["database", `${payload.database} (${latencyMs}ms)`],
    ["uptime", payload.uptime],
    ["time", payload.time],
  ];

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>System Health</title>
  <style>
    :root {
      --bg: #050807;
      --surface: rgba(8, 14, 11, 0.45);
      --ink: #f7f8fa;
      --muted: #8fa399;
      --line: rgba(255, 255, 255, 0.14);
      --accent: #00ff88;
      color-scheme: dark;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      overflow: hidden;
    }
    canvas#wave {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 0;
      pointer-events: none;
    }
    .card {
      position: relative;
      z-index: 1;
      width: 100%;
      min-height: 100vh;
      background: var(--surface);
      backdrop-filter: blur(22px) saturate(160%);
      -webkit-backdrop-filter: blur(22px) saturate(160%);
      padding: clamp(28px, 6vw, 72px);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .top {
      display: flex;
      justify-content: flex-end;
    }
    .content {
      width: 100%;
      max-width: 720px;
    }
    button {
      appearance: none;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--line);
      color: var(--muted);
      border-radius: 8px;
      padding: 6px 12px;
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
      font-size: 0.75rem;
      cursor: pointer;
      transition: color 0.15s, border-color 0.15s, background 0.15s;
    }
    button:hover {
      color: var(--ink);
      border-color: rgba(255, 255, 255, 0.35);
      background: rgba(255, 255, 255, 0.1);
    }
    h1 {
      font-weight: 700;
      font-size: clamp(3rem, 8vw, 4.75rem);
      line-height: 1;
      letter-spacing: -0.03em;
      margin: 0 0 10px;
    }
    h1 em {
      color: var(--accent);
      font-style: normal;
    }
    .subtitle {
      margin: 0 0 36px;
      color: var(--muted);
      font-size: 1rem;
    }
    dl {
      margin: 0;
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
      font-size: 0.9rem;
      font-variant-numeric: tabular-nums;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding: 14px 0;
      border-top: 1px solid var(--line);
    }
    .row:last-child { border-bottom: 1px solid var(--line); }
    dt { color: var(--muted); }
    dd { margin: 0; text-align: right; font-weight: 500; }
    .row:first-child dd { color: var(--accent); }
    .footer {
      display: flex;
      justify-content: space-between;
      color: var(--muted);
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
      font-size: 0.75rem;
    }
  </style>
</head>
<body>
  <canvas id="wave"></canvas>

  <main class="card">
    <div class="top">
      <button type="button" onclick="location.reload()">Refresh</button>
    </div>

    <div class="content">
      <h1>All <em>good.</em></h1>
      <p class="subtitle">Banking Service API is responding normally.</p>

      <dl>
        ${rows
          .map(([k, v]) => `<div class="row"><dt>${k}</dt><dd>${v}</dd></div>`)
          .join("\n        ")}
      </dl>
    </div>

    <div class="footer">
      <span>GET /health</span>
      <span id="timer">Auto-refresh in 30s</span>
    </div>
  </main>

  <script>
    const canvas = document.getElementById("wave");
    const ctx = canvas.getContext("2d");
    const gap = 24;
    let w = 0, h = 0;

    const dirs = [
      [1, 0],       // left -> right
      [0, 1],       // top -> bottom
      [0.7, 0.7],   // diagonal
      [-1, 0],      // right -> left
    ];
    let dirIdx = 0;
    let waveStart = performance.now();
    const cycleMs = 3000;

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(now) {
      ctx.clearRect(0, 0, w, h);

      if (now - waveStart >= cycleMs) {
        waveStart = now;
        dirIdx = (dirIdx + 1) % dirs.length;
      }

      const progress = Math.min((now - waveStart) / cycleMs, 1);
      const [dx, dy] = dirs[dirIdx];
      const maxDist = Math.abs(dx) * w + Math.abs(dy) * h;
      const bandWidth = 240;
      const front = -bandWidth + progress * (maxDist + bandWidth * 2);

      for (let x = gap / 2; x < w; x += gap) {
        for (let y = gap / 2; y < h; y += gap) {
          const proj = (dx < 0 ? w - x : x) * Math.abs(dx) + (dy < 0 ? h - y : y) * Math.abs(dy);
          const dist = Math.abs(proj - front);
          const intensity = Math.max(0, 1 - dist / bandWidth);
          const pulse = Math.pow(intensity, 1.8);

          const hue = 142 + pulse * 18; // bright neon green
          const radius = 1.4 + pulse * 4;
          const alpha = 0.14 + pulse * 0.86;

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = \`hsla(\${hue}, 100%, 62%, \${alpha})\`;
          ctx.fill();
        }
      }

      requestAnimationFrame(draw);
    }

    window.addEventListener("resize", resize);
    resize();
    requestAnimationFrame(draw);

    let left = 30;
    const el = document.getElementById("timer");
    setInterval(() => {
      left -= 1;
      if (left <= 0) location.reload();
      else el.textContent = "Auto-refresh in " + left + "s";
    }, 1000);
  </script>
</body>
</html>`;

  return res.status(httpCode).type("html").send(html);
});


app.use("/api/backend/util",utilRoutesFunction);

export { app };
