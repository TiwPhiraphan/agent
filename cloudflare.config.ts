import type { CloudflareConfig } from "cf/config";
import { bindings } from "cf/config";

export default {
  worker: {
    name: "agent",
    entrypoint: "./worker/index.ts",
    compatibilityDate: "2026-12-17",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      MYSAVE_ACCESS_PHONE: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      SESSION_NAME: bindings.text('session-token'),
      ADMIN_USERNAME: bindings.secret(),
      ADMIN_PASSWORD: bindings.secret(),
      HYPERDRIVE: bindings.hyperdrive({
        id: '81c8c29e44554f38afc4f7305fa86868',
        dev: { remote: true },
      }),
      POSTGRES_URL: bindings.secret(),
    },
  },
} satisfies CloudflareConfig;