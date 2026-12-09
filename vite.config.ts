import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {brandPng} from './tools/pwa/brand-png.mjs';
import pkg from './package.json';
export default defineConfig({ plugins: [react(),{name:'romantika-pwa-icons',apply:'build',generateBundle(){for(const size of [180,192,512])this.emitFile({type:'asset',fileName:'brand/app-icon-'+size+'.png',source:brandPng(size)});}}], define: { __ROMANTIKA_VERSION__: JSON.stringify(pkg.version.replace('+patch.','.')) } });
