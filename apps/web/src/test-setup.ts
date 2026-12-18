import 'fake-indexeddb/auto'

// jsdom's Blob has no arrayBuffer(), text() or stream(); browsers do.
const read = (blob: Blob) =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
if (!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () {
  return read(this)
}
if (!Blob.prototype.text) Blob.prototype.text = async function () {
  return new TextDecoder().decode(await read(this))
}
if (!Blob.prototype.stream) Blob.prototype.stream = function () {
  const blob = this
  return new ReadableStream({
    async start(controller) {
      controller.enqueue(new Uint8Array(await read(blob)))
      controller.close()
    },
  })
}

// Vitest 5.1.2 cannot hand jsdom >= 31.1 Blobs to Node's URL.createObjectURL
// (it looks for jsdom's old internal utils path and throws). Tests only need
// a unique blob: URL, so fall back to one when that happens.
const createObjectURL = URL.createObjectURL.bind(URL)
let blobUrls = 0
URL.createObjectURL = (obj: Blob | MediaSource) => {
  try {
    return createObjectURL(obj)
  } catch (err) {
    if (err instanceof TypeError && /jsdom Blob/.test(err.message)) return `blob:nexus-test/${++blobUrls}`
    throw err
  }
}
