"use strict";
// Own Wi-Fi for the phone controller. School and guest Wi-Fi often isolate devices from each other, so the computer can host a
// small network itself (Windows Mobile Hotspot, or NetworkManager on Linux). The phone joins it by scanning a Wi-Fi QR code.
const { execFile } = require("child_process");
const crypto = require("crypto");

const ALNUM = "abcdefghijkmnpqrstuvwxyz23456789";
const rand = (n) => Array.from(crypto.randomBytes(n), (b) => ALNUM[b % ALNUM.length]).join("");

/** Wi-Fi QR payload every Android camera and Wi-Fi settings screen understands. Special characters are escaped. */
function wifiPayload(ssid, pass) {
  const esc = (s) => String(s).replace(/([\\;,:"])/g, "\\$1");
  return `WIFI:T:WPA;S:${esc(ssid)};P:${esc(pass)};;`;
}

const PS_HEAD = `$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asOp=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
$asAct=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'})[0]
[void][Windows.Networking.Connectivity.NetworkInformation,Windows.Networking.Connectivity,ContentType=WindowsRuntime]
[void][Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager,Windows.Networking.NetworkOperators,ContentType=WindowsRuntime]
$p=[Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
if(-not $p){throw 'Connect this computer to a network first: the hotspot shares that connection.'}
$m=[Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($p)
`;
const PS_START = PS_HEAD + `$c=New-Object Windows.Networking.NetworkOperators.NetworkOperatorTetheringAccessPointConfiguration
$c.Ssid=$env:LODICA_SSID;$c.Passphrase=$env:LODICA_PASS
if($m.TetheringOperationalState -eq 1){$t=$asOp.MakeGenericMethod([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult]).Invoke($null,@($m.StopTetheringAsync()));[void]$t.Wait(-1)}
$t=$asAct.Invoke($null,@($m.ConfigureAccessPointAsync($c)));[void]$t.Wait(-1)
$t=$asOp.MakeGenericMethod([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult]).Invoke($null,@($m.StartTetheringAsync()));[void]$t.Wait(-1)
$r=$t.Result
if($r.Status -ne 0){throw ('Hotspot did not start: '+$r.AdditionalErrorMessage+' ('+$r.Status+')')}
'ok'`;
const PS_STOP = PS_HEAD + `if($m.TetheringOperationalState -eq 1){$t=$asOp.MakeGenericMethod([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult]).Invoke($null,@($m.StopTetheringAsync()));[void]$t.Wait(-1)}
'ok'`;

const defaultRun = (file, args, env) => new Promise((resolve, reject) => {
  execFile(file, args, { env: { ...process.env, ...env }, timeout: 60000, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
    if (err) return reject(new Error(String(stderr || stdout || err.message).trim().split(/\r?\n/).filter(Boolean).pop() || "failed"));
    resolve(String(stdout || ""));
  });
});

/** `nmcli -t -f DEVICE,TYPE device` -> first Wi-Fi interface name. */
function wifiDevice(text) {
  for (const line of String(text || "").split(/\r?\n/)) {
    const [dev, type] = line.split(":");
    if (dev && type === "wifi") return dev;
  }
  return null;
}

function create(platform = process.platform, run = defaultRun) {
  let current = null;
  return {
    get current() { return current; },
    supported: platform === "win32" || platform === "linux",
    /** Starts the hotspot with a fresh name and password. Resolves { ok, ssid, pass, payload } or { ok: false, error }. */
    async start() {
      const ssid = "Lodica-" + rand(4), pass = rand(10);
      try {
        if (platform === "win32") {
          await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", PS_START], { LODICA_SSID: ssid, LODICA_PASS: pass });
        } else if (platform === "linux") {
          const dev = wifiDevice(await run("nmcli", ["-t", "-f", "DEVICE,TYPE", "device"], {}));
          if (!dev) return { ok: false, error: "No Wi-Fi adapter found" };
          await run("nmcli", ["device", "wifi", "hotspot", "ifname", dev, "ssid", ssid, "password", pass], {});
        } else return { ok: false, error: "Hosting Wi-Fi is not supported on this system. Use Windows or Linux." };
      } catch (e) { return { ok: false, error: String(e.message || e).slice(0, 300) }; }
      current = { ssid, pass, payload: wifiPayload(ssid, pass) };
      return { ok: true, ...current };
    },
    async stop() {
      try {
        if (platform === "win32") await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", PS_STOP], {});
        else if (platform === "linux") await run("nmcli", ["connection", "down", "Hotspot"], {});
      } catch (e) { current = null; return { ok: false, error: String(e.message || e).slice(0, 300) }; }
      current = null;
      return { ok: true };
    },
  };
}

module.exports = { create, wifiPayload, wifiDevice, rand, PS_START };
