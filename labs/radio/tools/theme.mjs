import {readFileSync,writeFileSync} from 'node:fs'
import {sheet} from './look.mjs'
// Keep the unmodified QMKit sheet visible as its own resource.
const path=new URL('../web/kit/demos.css', import.meta.url)
const vars=sheet(path).slice(0,-readFileSync(path,'utf8').length)
writeFileSync(new URL('../web/theme.css',import.meta.url),vars.trimEnd()+'\n')
