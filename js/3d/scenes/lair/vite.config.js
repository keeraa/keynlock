import {defineConfig} from 'vite';
import {archiveLocationAssets} from '../../core/locations/archive-assets-plugin.mjs';

export default defineConfig(({mode})=>({
 optimizeDeps:{entries:['index.html']},
 plugins:[archiveLocationAssets({enabled:mode!=='manor-release'})],
}));
