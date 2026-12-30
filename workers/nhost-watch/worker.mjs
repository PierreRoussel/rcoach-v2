/** Worker Cloudflare lancé chaque minute (wrangler.toml). Aucune adresse publique. */
import { DurableObject } from 'cloudflare:workers'

import { tick } from './watch.mjs'

/** Un seul exemplaire garde l'état : deux passages ne peuvent pas signaler la même panne. */
export class NhostWatch extends DurableObject {
  #running = false

  async run() {
    if (this.#running) return
    this.#running = true
    try {
      const result = await tick({
        state: await this.ctx.storage.get('state'),
        save: (state) => this.ctx.storage.put('state', state),
        env: this.env,
      })
      if (result.down.length > 0) console.warn(JSON.stringify({ down: result.down, wake: result.wake }))
    } finally {
      this.#running = false
    }
  }
}

export default {
  async scheduled(_controller, env) {
    await env.WATCH.get(env.WATCH.idFromName('production')).run()
  },
}
