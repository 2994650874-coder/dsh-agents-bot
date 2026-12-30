import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const read = f => fs.readFileSync(f,'utf8')
const pkg = JSON.parse(read('plugin/package.json'))
const pages = ['README.md','工程文档/README.md','工程文档/当前架构总览.md','工程文档/模块/伴侣与衣橱.md','工程文档/阶段交付.md']
for (const lang of ['zh','en']) {
  const meta = JSON.parse(read('plugin/locale/'+lang+'.json')).meta
  assert(meta.title && meta.description)
  pages.push(path.join('plugin',meta.detail))
}
for (const page of pages) {
  for (const [,url] of read(page).matchAll(/\]\(([^)]+)\)/g)) {
    const file = url.split(/[?#]/)[0]
    if (!file || /^(https?:|mailto:)/.test(file)) continue
    assert(fs.existsSync(path.resolve(path.dirname(page),file)),page+' -> '+file)
  }
}
assert(fs.existsSync(path.join('plugin',pkg.icon)))
const name = pkg.name+'-'+pkg.version+'.tgz'
const hash = createHash('sha256').update(fs.readFileSync('发行包/'+name)).digest('hex')
assert(read('发行包/SHA256SUMS.txt').split(/\r?\n/).includes(hash+'  '+name))
assert(read('README.md').includes('发行包/'+name))
console.log('Verified', pages.length, 'current pages, icon and',name)
