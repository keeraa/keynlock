import {buildHosted} from './build-hosted.mjs';
await buildHosted(undefined,{includeLair:true});
console.log('Connected preview ready: serve dist/client, enter /lair/');
