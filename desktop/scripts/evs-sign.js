// electron-builder afterSign hook (runs after the Authenticode signing, which would otherwise invalidate it): sign the app with castlabs EVS (VMP) so Widevine licenses are granted.
// Runs only when EVS_ACCOUNT_NAME and EVS_PASSWD are set (release CI); local builds are left unsigned.
const { spawnSync } = require("child_process");

exports.default = async function (ctx) {
  if (!process.env.EVS_ACCOUNT_NAME || !process.env.EVS_PASSWD) { console.log("evs: no credentials, not signing"); return; }
  if (ctx.electronPlatformName !== "win32" && ctx.electronPlatformName !== "windows") return; // only Windows builds need VMP signing here
  const py = process.platform === "win32" ? "python" : "python3";
  const run = (args) => {
    const r = spawnSync(py, ["-m", ...args], { stdio: "inherit" });
    if (r.status !== 0) throw new Error("evs failed: " + args.join(" "));
  };
  run(["castlabs_evs.account", "reauth"]);
  run(["castlabs_evs.vmp", "sign-pkg", ctx.appOutDir]);
};
