// cs #205: drop author drafts (by exact Welsh) from a checkpoint so their slot reopens. usage: node drop.cjs <lego_id> "<welsh>"...
const fs = require('fs'), f = `${__dirname}/drafts/sv2/${process.argv[2]}.json`, r = JSON.parse(fs.readFileSync(f));
const drop = new Set(process.argv.slice(3)); const before = r.drafts.length; r.drafts = r.drafts.filter((d) => !drop.has(d.target));
console.log(`${process.argv[2]}: dropped ${before - r.drafts.length}`); fs.writeFileSync(f, JSON.stringify(r, null, 1));
