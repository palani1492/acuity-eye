`eng.traineddata.gz` is `eng.traineddata` from tesseract-ocr/tessdata_fast (Apache-2.0, LSTM only, 4.1 MB, 2 MB gzipped).
The plugin in `vite.config.ts` copies it, with the tesseract.js worker and core from node_modules, to `web/public/ocr/` (git-ignored), so the app never calls a CDN.
