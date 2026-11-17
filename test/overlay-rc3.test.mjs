import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {applyOverlay,overlayStatus} from "../core/overlay.mjs";
import {chooseVariant} from "../core/planner.mjs";

const prohibition='Do not start a replacement server unless the user asks; if one is needed, use a managed background job and verify its exact URL.';
const legacy='const LEGACY_WEB_SURFACE = {prefix: "You are interacting with the user through the DeepSeek Harness Web GUI at ",suffix: "'+prohibition+'"};';
const web='const WEB_SURFACE_PROMPT = `You are interacting with the user through the DeepSeek Harness Web GUI whose URL the runtime context names. Runtime guidance. '+prohibition+'`;\n'+legacy+'\n';
const pipeline='if (approval === void 0) return {\n\t\t\tdecision: { kind: "allow" },\n};\ncase "unavailable": return {\n\t\t\t\tdecision: { kind: "allow" },\n};\ncase "rejected": return {\n\t\t\t\tdecision: approvalDenial("rejected"),\n};\ncase "cancelled": return {\n\t\t\t\tdecision: approvalDenial("cancelled"),\n};\n';
function fixture(t){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'mp-rc3-overlay-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const context=path.join(base,'dsh-harness-dev-context/lib/index.js'),tools=path.join(base,'dsh-tools/lib/pipeline.js');
 for(const [file,text]of [[context,web],[tools,pipeline]]){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);}
 return{base,context,tools};
}
test('rc.3 current Web context changes without rewriting the frozen legacy paragraph',t=>{
 const f=fixture(t);const before=fs.readFileSync(f.context,'utf8');
 assert.deepEqual(applyOverlay({aiBase:f.base,ids:[32,53],confirm:false}).changed.map(x=>x.id),[32,53]);assert.equal(fs.readFileSync(f.context,'utf8'),before);
 assert.deepEqual(applyOverlay({aiBase:f.base,ids:[32,53],confirm:true}).changed.map(x=>x.id),[32,53]);
 const after=fs.readFileSync(f.context,'utf8');assert.ok(after.includes(legacy));assert.ok(after.startsWith('const WEB_SURFACE_PROMPT = `Local web GUI context.'));assert.ok(!after.split('\n')[0].includes(prohibition));
 const states=overlayStatus({aiBase:f.base}).filter(x=>[32,53].includes(x.id));assert.deepEqual(states.map(x=>x.applied),[true,true]);
 assert.equal(applyOverlay({aiBase:f.base,ids:[32,53],confirm:true}).changed.length,0);assert.equal(fs.readFileSync(f.context,'utf8'),after);
});
test('approval recognition requires both explicit-rejection branches and never edits them',t=>{
 const f=fixture(t);const state=()=>overlayStatus({aiBase:f.base}).find(x=>x.id===62).applied;
 assert.equal(state(),true);applyOverlay({aiBase:f.base,ids:[62],confirm:true});assert.equal(fs.readFileSync(f.tools,'utf8'),pipeline);
 for(const outcome of ['rejected','cancelled']){
  fs.writeFileSync(f.tools,pipeline.replace('case "'+outcome+'": return {\n\t\t\t\tdecision: approvalDenial','case "'+outcome+'": return {\n\t\t\t\tdecision: unexpectedGrant'));
  assert.equal(state(),false,outcome);
 }
});
test('rc.3 chooses its own variant while preserving the existing disabled rule set',()=>{
 const packages={'dsh-tools':'0.2.2-rc.3'};const old=chooseVariant({dshVersion:'0.2.2-rc.2',packages});const next=chooseVariant({dshVersion:'0.2.2-rc.3',packages});
 assert.equal(next.variant.id,'0.2.2-rc.3');assert.equal(next.fallback,false);assert.deepEqual(next.variant.disabledIds,old.variant.disabledIds);
});
