const code = require('../build.cjs');
// Legacy scenarios access mutable game fields by their former short names.
const bridge = `
const playerBeam = state.player.beam;
for (const group of [state,state.run,state.runtime,state.input,state.player]) {
  for (const key of Object.keys(group)) {
    if (['run','runtime','input','x','y','radius','angle','beam'].includes(key)) continue;
    Object.defineProperty(globalThis,key,{configurable:true,get:()=>group[key],set:value=>{group[key]=value}});
  }
}`;
module.exports = "'use strict';\n"+code+bridge;
