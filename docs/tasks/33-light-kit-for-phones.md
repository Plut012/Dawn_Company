# 33 — The light kit for phones

## Goal
`./dev.sh` gives phones the built game while the laptop keeps hot reload. Agreed with the user on 2026-12-24.

## Why
Vite's dev page is about 7.8 MB in 71 uncompressed files, and it reloads itself whenever its own socket drops. The
build is about 220 KB of script, gzipped and cached by the game server.

## Scope (`dev.sh`, `README.md`)
- `dev.sh` also runs `vite build --watch` as a third voice, tagged and coloured like the others, so `dist/` follows
  the source. Its chatter is cut to one line per rebuild; build errors show in rust. Ctrl+C stops all three.
- The **phones** link and QR point at the game server (which already serves `dist/`), not at Vite. The two laptop links
  stay on Vite. Links are printed only once there is a finished build from this run to serve.
- The game server's default port in `dev.sh` becomes **8080**, because that and 5199 are the ports the user's firewall
  already has open. `DS_PORT` still overrides. `dev.sh` and `run.sh` then share a port: the existing "stand it down"
  behaviour applies; say so in the header comment and the README.
- A phone has to reload by hand to get a new build; say so in one dim line under the link.
- A server restart is not needed after a rebuild; check that this is true.

## Out
The firewall, NetworkManager or any other system setting. Do not run `sudo`. `run.sh` stays as it is.

## Check
- Use spare ports (`DS_PORT`, `DS_VITE_PORT`) and stop only what you started.
- Fetch the phones link over the LAN address: script gzipped, total size reported. Touch a client file, see the
  rebuild and that the server serves the new script; put the file back.
- Ctrl+C (SIGINT) leaves none of the three running. A second start stands the first one down cleanly, all three.
- `bash -n dev.sh`.
