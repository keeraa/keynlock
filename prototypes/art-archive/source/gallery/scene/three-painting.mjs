/** Three.js r187-compatible adapter, without an implicit dependency on a specific Three build. */
export class PaintingTexturePool {
  constructor() { this.entries = new Map(); }
  async acquire(url, load) {
    let entry = this.entries.get(url);
    if (!entry) {
      entry = { refs: 0, promise: Promise.resolve().then(load) };
      this.entries.set(url, entry);
      entry.promise.catch(() => { if (this.entries.get(url) === entry) this.entries.delete(url); });
    }
    entry.refs++;
    try { return await entry.promise; }
    catch (err) { this.release(url); throw err; }
  }
  release(url) {
    const entry = this.entries.get(url);
    if (!entry) return;
    entry.refs--;
    if (entry.refs > 0) return;
    this.entries.delete(url);
    entry.promise.then(texture => texture.dispose());
  }
  disposeAll() {
    for (const [url, entry] of this.entries) {
      this.entries.delete(url);
      entry.promise.then(texture => texture.dispose());
    }
  }
}

/** Returns {object, widthM, heightM, dispose}. Await only for visible paintings. */
export async function createPaintingObject({
  THREE, painting, imageUrl, pool = null,
  loader = null, heightM = null, frameWidthM = 0.045, frameDepthM = 0.03,
  frameColor = 0x594335, maxAnisotropy = 4,
} = {}) {
  if (!THREE || !painting || !imageUrl) throw new Error('THREE, painting, imageUrl required');
  const actualSize = painting.physicalSizeM;
  const h = heightM ?? actualSize?.height ?? 0.9;
  const w = (heightM === null && actualSize) ? actualSize.width
    : h * painting.image.widthPx / painting.image.heightPx;
  if (![w, h, frameWidthM, frameDepthM].every(Number.isFinite)
    || w <= 0 || h <= 0 || frameWidthM < 0 || frameDepthM <= 0) {
    throw new Error('Invalid painting geometry');
  }
  const textureLoader = loader ?? new THREE.TextureLoader();
  const loadTexture = async () => {
    const t = await textureLoader.loadAsync(imageUrl);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.max(1, maxAnisotropy);
    return t;
  };
  const texture = pool ? await pool.acquire(imageUrl, loadTexture) : await loadTexture();
  const object = new THREE.Group();
  object.name = `painting:${painting.id}`;
  object.userData.paintingId = painting.id;
  object.userData.hall = painting.placement.hall;
  object.userData.wall = painting.placement.wall;
  const canvasMaterial = new THREE.MeshBasicMaterial({ map: texture, side: THREE.FrontSide });
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), canvasMaterial);
  canvas.name = `canvas:${painting.id}`;
  canvas.position.z = frameDepthM * 0.52;
  object.add(canvas);
  const frameMaterial = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.8 });
  const bars = [
    { name: 'left', size: [frameWidthM, h + frameWidthM * 2, frameDepthM], x: -(w + frameWidthM) / 2, y: 0 },
    { name: 'right', size: [frameWidthM, h + frameWidthM * 2, frameDepthM], x: (w + frameWidthM) / 2, y: 0 },
    { name: 'top', size: [w, frameWidthM, frameDepthM], x: 0, y: (h + frameWidthM) / 2 },
    { name: 'bottom', size: [w, frameWidthM, frameDepthM], x: 0, y: -(h + frameWidthM) / 2 },
  ];
  const frame = new THREE.Group();
  frame.name = `frame:${painting.id}`;
  for (const bar of bars) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...bar.size), frameMaterial);
    mesh.name = bar.name;
    mesh.position.set(bar.x, bar.y, 0);
    frame.add(mesh);
  }
  object.add(frame);
  let disposed = false;
  return {
    object, widthM: w + 2 * frameWidthM, heightM: h + 2 * frameWidthM,
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.geometry.dispose();
      canvasMaterial.dispose();
      for (const mesh of frame.children) mesh.geometry.dispose();
      frameMaterial.dispose();
      if (pool) pool.release(imageUrl); else texture.dispose();
    },
  };
}
