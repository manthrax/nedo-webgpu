import {defineConfig} from 'vite'

export default defineConfig({
  define:{__PAPER_PHYSICS__:'true'},
  build:{rollupOptions:{input:['index.html','origami/index.html']}}
})
