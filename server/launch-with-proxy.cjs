const { execFileSync, spawn } = require("node:child_process");

function windowsProxyUrl() {
  if (process.platform !== "win32") return null;
  try {
    const output = execFileSync("reg.exe", [
      "query",
      "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings",
      "/v",
      "ProxyEnable",
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    if (!/ProxyEnable\s+REG_DWORD\s+0x1/i.test(output)) return null;
    const serverOutput = execFileSync("reg.exe", [
      "query",
      "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings",
      "/v",
      "ProxyServer",
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const value = serverOutput.match(/ProxyServer\s+REG_SZ\s+(.+)/i)?.[1]?.trim();
    if (!value) return null;
    const specific = value.split(";").find((item) => /^https?=/i.test(item))?.split("=").slice(1).join("=");
    const proxy = specific || value;
    return /^https?:\/\//i.test(proxy) ? proxy : `http://${proxy}`;
  } catch {
    return null;
  }
}

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || windowsProxyUrl();
const env = { ...process.env };
if (proxy) {
  env.HTTP_PROXY ||= proxy;
  env.HTTPS_PROXY ||= proxy;
  env.NODE_USE_ENV_PROXY = "1";
  const noProxy = new Set((env.NO_PROXY || env.no_proxy || "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean));
  for (const host of ["localhost", "127.0.0.1", "::1"]) noProxy.add(host);
  env.NO_PROXY = [...noProxy].join(",");
  env.no_proxy = env.NO_PROXY;
}

const args = process.argv.slice(2);
if (process.allowedNodeEnvironmentFlags.has("--use-env-proxy")) args.unshift("--use-env-proxy");
const child = spawn(process.execPath, args, { stdio: "inherit", env });
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
