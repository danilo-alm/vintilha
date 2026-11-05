# Chromium seccomp profile

`chromium-seccomp.json` derives from the Moby/Docker allowlist at:
https://github.com/moby/profiles/blob/seccomp/v0.3.0/seccomp/default.json

Upstream raw-file SHA-256: `6416b47770785a41ac59073cdc77d9fe98517df2799dc83ef207e622de3053f6`.

The final rule allows `clone`, `setns` and `unshare` as recommended by Playwright for the user namespace sandbox. It also allows `chroot` for Chromium's sandbox after all container capabilities are dropped. Host namespace kernel capability checks remain enforced. No SYS_ADMIN capability or Chromium sandbox bypass is enabled.

Sources consulted on 2026-11-05:

- https://playwright.dev/docs/docker
- https://github.com/moby/profiles/tree/seccomp/v0.3.0

The original profile is licensed under Apache-2.0; see SECCOMP-LICENSE. Local adaptation is part of Vintilha. The older profile distributed with Playwright v1.64.1 did not start with this host's Docker/runc; the modern base passed a real non-root Chromium PDF smoke with the sandbox enabled, network disabled and all capabilities dropped.
