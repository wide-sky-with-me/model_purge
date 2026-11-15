import { Worker, SHARE_ENV } from 'node:worker_threads'

const READ_OPS = new Set(['platformEnvAdaptStatus', 'platformConfigGet'])

/** Owns background environment scans; reads share work until a configuration write invalidates it. */
export class PlatformScanner {
  constructor(root, { timeoutMs, maxPending }, workerUrl = new URL('./platform-scanner-worker.js', import.meta.url)) {
    this.root = root
    this.timeoutMs = timeoutMs
    this.maxPending = maxPending
    this.workerUrl = workerUrl
    this.worker = null
    this.pending = new Map()
    this.reads = new Map()
    this.sequence = 0
    this.revision = 0
    this.closed = false
    this.termination = Promise.resolve()
  }

  /** Execute an existing environment operation; a completed read is never cached. */
  run(request) {
    if (this.closed) return Promise.reject(new Error('环境检查已停止，请刷新页面'))
    if (!READ_OPS.has(request.op)) {
      this.revision += 1
      return this.send(request).finally(() => { this.revision += 1 })
    }
    const shared = this.reads.get(request.op)
    if (shared) return shared
    const read = this.readCurrent(request).finally(() => { this.reads.delete(request.op) })
    this.reads.set(request.op, read)
    return read
  }

  async readCurrent(request) {
    for (;;) {
      const revision = this.revision
      const value = await this.send(request)
      if (revision === this.revision) return value
    }
  }

  async send(request) {
    await this.termination
    if (this.closed) throw new Error('环境检查已停止，请刷新页面')
    if (this.pending.size >= this.maxPending) throw new Error('环境检查繁忙，请稍后重试')
    const worker = this.worker || this.start()
    const id = ++this.sequence
    worker.ref()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.stopWorker(worker, new Error('环境检查超时，请重试；若刚保存配置，请刷新确认保存结果'))
      }, this.timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      try { worker.postMessage({ id, root: this.root, request }) }
      catch (error) { this.stopWorker(worker, error) }
    })
  }

  start() {
    const worker = new Worker(this.workerUrl, { execArgv: [], env: SHARE_ENV })
    this.worker = worker
    worker.on('message', (message) => {
      if (this.worker !== worker) return
      const task = this.pending.get(message.id)
      if (!task) return
      this.pending.delete(message.id)
      clearTimeout(task.timer)
      if (message.ok) task.resolve(message.value)
      else task.reject(new Error(message.error))
      if (this.pending.size === 0) worker.unref()
    })
    worker.on('error', (error) => { this.stopWorker(worker, error) })
    worker.on('exit', () => { this.stopWorker(worker, new Error('环境检查线程已退出，请重试')) })
    return worker
  }

  stopWorker(worker, error) {
    if (this.worker !== worker) return
    this.worker = null
    for (const task of this.pending.values()) {
      clearTimeout(task.timer)
      task.reject(error)
    }
    this.pending.clear()
    this.termination = worker.terminate().then(() => undefined)
  }

  /** Reject new work, settle waiting readers and await the worker's actual exit. */
  async close() {
    this.closed = true
    if (this.worker) this.stopWorker(this.worker, new Error('环境检查已停止，请刷新页面'))
    await this.termination
    await Promise.allSettled(this.reads.values())
  }
}
