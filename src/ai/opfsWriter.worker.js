/**
 * Worker de escrita no OPFS usando FileSystemSyncAccessHandle.
 * Escreve os pedaços do download diretamente no arquivo (sem cópia "swap"),
 * o que permite pausar/retomar downloads de vários GB com eficiência.
 * Protocolo: {id, cmd:'open'|'write'|'flush'|'close', dir, name, chunk}
 */
let handle = null;

self.onmessage = async (e) => {
  const { id, cmd, dir, name, chunk } = e.data;
  try {
    let result = null;
    if (cmd === 'open') {
      const root = await navigator.storage.getDirectory();
      const d = await root.getDirectoryHandle(dir, { create: true });
      const fh = await d.getFileHandle(name, { create: true });
      if (handle) { try { handle.close(); } catch { /* sem efeito: pode ignorar */ } }
      handle = await fh.createSyncAccessHandle();
      result = handle.getSize();
    } else if (cmd === 'write') {
      const view = new Uint8Array(chunk);
      handle.write(view, { at: handle.getSize() });
      result = handle.getSize();
    } else if (cmd === 'truncate') {
      handle.truncate(0);
      result = 0;
    } else if (cmd === 'flush') {
      handle.flush();
    } else if (cmd === 'close') {
      if (handle) { handle.flush(); handle.close(); handle = null; }
    }
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
