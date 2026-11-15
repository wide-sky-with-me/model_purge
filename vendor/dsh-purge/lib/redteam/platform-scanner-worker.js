import { parentPort } from 'node:worker_threads'
import {
  envAdaptStatus, markEnvAdaptSkip, platformSummary, savePlatformConfig, assignToolkitFolder,
} from './platform-config.js'

/** The environment API uses the same operations and result fields in its owned worker. */
parentPort.on('message', ({ id, root, request }) => {
  try {
    let value
    switch (request.op) {
      case 'platformEnvAdaptStatus': value = envAdaptStatus(root); break
      case 'platformEnvAdaptSkip': value = markEnvAdaptSkip(root, request.skip === undefined ? true : !!request.skip); break
      case 'platformConfigGet': value = platformSummary(root); break
      case 'platformConfigSave':
        savePlatformConfig(request.config || {}, root)
        value = platformSummary(root)
        break
      case 'platformAssignToolkit': value = assignToolkitFolder(request.dir, root); break
      default: throw new Error('未知的环境检查操作')
    }
    parentPort.postMessage({ id, ok: true, value })
  } catch (error) {
    parentPort.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
})
