import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Dev-only: serve locally generated WSI tiles from ./wsi-local at /wsi-test/*.
// Lives outside public/ so the 1+ GB of tiles never get copied into dist/.
function wsiLocalTiles() {
  const root = path.resolve('wsi-local');
  const types = { '.dzi': 'application/xml', '.jpg': 'image/jpeg' };
  return {
    name: 'wsi-local-tiles',
    configureServer(server) {
      server.middlewares.use('/wsi-test', (req, res, next) => {
        const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
        if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
        res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
        fs.createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [wsiLocalTiles()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
